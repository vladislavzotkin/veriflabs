//В получили AST (объекты типа Module, fun, assign, return, bin, call).
// Тут этот AST превращается в WebAssembly-модуль

import { writeFileSync } from "fs";
import { c, BufferedEmitter, LocalEntry } from "../../wasm";
import { Module } from "../../lab08";
export { FunnyError } from "../../lab08";

//c — объект, в котором лежат функции для построения wasm.
// i32 — набор фабрик для инструкций целого 32-битного типа:
// i32.const(n) — положить константу n на стек
// i32.add(a, b) — сложить два значения
// i32.sub(a, b) — вычесть
// i32.mul(a, b) — умножить
// i32.div_s(a, b) — деление 
// varuint32 кодирует число

// В WebAssembly нет команды while, там

// block — как внешний контейнер
// loop — сам цикл
// br — прыгнуть назад/выйти
// br = branch сделать прыжок
// br (0 или 1) в начала или выйти из цикла
const {
  i32,
  varuint32,
  get_local, // для чтения и записи локальной переменной 
  set_local,
  call, // создать инструкцию вызова функции
  if_,
  void_block,
  void_loop, //циклический блок 
  br_if, // условные переходы 
  str_ascii, // чтобы перевести строку для wasm (массив байт)
  export_entry,
  func_type_m,
  function_body,
  type_section,
  function_section,
  export_section,
  code_section,
  module: wasm_module,
  external_kind,
  local_entry,
} = c as any; //чтобы каждый раз не писать c.i32, а просто i32.


// пробуем взять из с функцию return
const returnOp = (c as any).return_ ?? (c as any).return;

// берем из с функцию br 
const br = (c as any).br;

// Таблица соответсвий (оператор и wasm функуция)
//?? оператор типа если слева null берем справа

const binOpMap: Record<string, any> = {
  "+": i32.add,
  "-": i32.sub,
  "*": i32.mul,
  "/": i32.div_s,
  "%": i32.rem_s ?? (c as any).i32_rem_s,

  "<": i32.lt_s ?? (c as any).i32_lt_s,
  "<=": i32.le_s ?? (c as any).i32_le_s,
  ">": i32.gt_s ?? (c as any).i32_gt_s,
  ">=": i32.ge_s ?? (c as any).i32_ge_s,
  "==": i32.eq ?? (c as any).i32_eq,
  "!=": i32.ne ?? (c as any).i32_ne,
};

// i32.eqz проверка равно ли нулю в wasm.
//x: any wasm код сам например рез компиляции while 
function I32Eqz(x: any): any {
  if (typeof i32.eqz === "function") return i32.eqz(x); // Если в библиотеке есть эта функция то тип function
  if (typeof (c as any).i32_eqz === "function") return (c as any).i32_eqz(x); //тоже самое тк в разных версиях библ авторы могли по разному назвать функцию
  throw new Error("i32.eqz not found in wasm DSL");
}



type FunAny = any; // создаем имя (чтобы ожидалась функция из AST) FunAny - объект функции Funny

export async function compileModule<M extends Module>( //дженерик нужен чтобы ts не ругался, что работаем с .functions
  m: M, // Модуль из 8 лабы
  name?: string
): Promise<WebAssembly.Exports> { // вернем объект с экспортированными функциями wasm
  const funs: FunAny[] = (m as any).functions ?? []; //список фукнций у модуля

  // Словарь. Ключ - имя функции и номер ее
  const funIndex = new Map<string, number>();
  funs.forEach((f, i) => funIndex.set(f.name, i)); // сама индексация


  const types = funs.map((f) => // пробегаемся по каждой функции и строим тип wasm. То есть массив типов для всех функций 
    func_type_m(
      new Array((f.parameters ?? []).length).fill(i32), //вычисляем кол во параметров и заполняем i32
      new Array((f.returns ?? []).length).fill(i32)
    )
  );
  const tsec = type_section(types); //секция из этих типов


  const fsec = function_section(funs.map((_: any, i: number) => varuint32(i))); // секция из функуций

  
  const esec = export_section(
    funs.map((f, i) => //пробегаемся по всем, str_ascii(f.name) имя в формате аски строки, varuint32(i) индекс функции внутри модуля
      export_entry(str_ascii(f.name), external_kind.function, varuint32(i))
    )
  );

  // для каждой функции вызываем compileFunctionBody передаем AST, индексы. Возвращает тело wasm. bodies Массив тел для всех инструкций
  const bodies = funs.map((f) => compileFunctionBody(f, funIndex, funs));
  const csec = code_section(bodies);

// wasm_module() собираем полный wasm-модуль из секций
// tsec — типы
// fsec — список функций
// esec — экспорты
// csec — тела функций
// mod — это объект, в нем сколько байт нужно (mod.z),
// также имеет возможность записать себя в буфер (emit()).
  const mod = wasm_module([tsec, fsec, esec, csec]);

  const emitter = new BufferedEmitter(new ArrayBuffer(mod.z)); //буфер под байты wasm
  mod.emit(emitter);

  // bytes для сохранения 
  if (name) {
    try {
      const bytes = new Uint8Array(emitter.buffer, 0, mod.z);
      writeFileSync(`${name}.wasm`, bytes); //записали эти байты в файл и по имени будет имя.wasm
    } catch {}
  }

  const inst = await WebAssembly.instantiate(emitter.buffer); //Считали байты, проверка на валидный ли wasm, и создает экземпляр модуля
  // //emitter.buffer кусок памяти с байтами и возвращает объект 
//   {
//   module: ...
//   instance: {
//     exports: { main: [Function], sum: [Function], }
// 
  return inst.instance.exports;
}

// =====================================================
// =============== Компиляция функции ==================
// =====================================================

function compileFunctionBody(
  f: FunAny, // AST функция 
  funIndex: Map<string, number>, // в мапе индекс
  allFuns: FunAny[] 
) {
  //имена всех параметров
  const params = (f.parameters ?? []).map((p: any) => p.name);
  const rets = (f.returns ?? []).map((p: any) => p.name);
  const locals = (f.locals ?? []).map((p: any) => p.name);

  // env: params + returns + locals и индексируем 
  const env = new Map<string, number>();
  [...params, ...rets, ...locals].forEach((n, i) => env.set(n, i));

  // Wasm locals = returns + locals
  const localCount = rets.length + locals.length; // общее кол во
  const localEntries: LocalEntry[] = //если есть локальные то в массив
    localCount > 0 ? [local_entry(varuint32(localCount), i32)] : [];

  const code: any[] = [];

  if (f.body) { // Если у функции есть тело, компилируем все тело функциии возвращаем массив инструкций 
    code.push(...compileStmt(f.body, env, funIndex, allFuns, rets.length));
  }

  // для каждой возвращаемой переменной узнаем индекс и кладем ее на стек
  for (const r of rets) {
    code.push(get_local(i32, env.get(r)!));
  }

  return function_body(localEntries, code); // тело wasm функций 
}

//Компилятор строчки кода funny в список wasm команд

function compileStmt(
  s: any, // любой оператор
  env: Map<string, number>, // мапа переменных
  funIndex: Map<string, number>, // мапа индексов функций 
  allFuns: FunAny[],
  retCount: number // сколько значений возвращает функция 
): any[] {
  if (!s) return [];

  switch (s.type) {
    case "block": {
      const ops: any[] = []; // массив для команд для всего блока
      for (const st of s.statements ?? []) {
        ops.push(...compileStmt(st, env, funIndex, allFuns, retCount)); // компилируем и в массив
      }
      return ops;
    }

    case "assign": {
      const rhsExprs = s.rhs ?? []; // список выражений справа и имена слева
      const lhs: string[] = s.lhs ?? [];

      const rhsOps = rhsExprs.map((e: any) =>
        compileExprSingle(e, env, funIndex, allFuns) // для каждого выражения сперава компилируем 
      );

      const ops: any[] = []; // итоговые команды присваивания вида положить что то на стек или записать в переменную
      const n = Math.min(lhs.length, rhsOps.length);  //сколько пар слева-справа обрабатывать
      for (let i = 0; i < n; i++) {
        const idx = env.get(lhs[i])!; // lhs[i] имя переменной, берем индекс. ! - точно не null
        ops.push(set_local(idx, rhsOps[i])); //rhsOps[i] wasm код считает выражение справа и кладем на стек число
      }
      return ops;
    }

    case "return": {
      const exprs = s.values ?? []; // берем выражения после return
      const ops: any[] = []; // массив для wasm команд которые надо выполнить до return
      for (const e of exprs) { //цикл по всем выражениям, считаем, кладем на стек
        ops.push(compileExprSingle(e, env, funIndex, allFuns));
      }
      if (returnOp) ops.push(returnOp());
      return ops;
//  returnOp — это функция, которая делает wasm-команду return.

// Если она есть , мы кладём в ops ещё одну команду:
// returnOp()
// То есть:
// для return x+1; в ops будет:
// код, который считает x+1 и кладёт на стек


// компилятор делает returnOp() это наш return
// когда программа до него доходит  функция сразу заканчивается
// всё, что написано дальше, уже никогда не выполняется
// Это первый способ завершения — явный return.

// Если не написали return, но функция обязана что-то вернуть
// Поэтому компилятор в конце функции сам добавляет: get local взять и вернуть значение

    }

    case "if": {
      const condOp = compileExprSingle(s.cond, env, funIndex, allFuns); //выражение внутри ( )
      const thenOps = compileStmt(s.then, env, funIndex, allFuns, retCount); // оператор после if когда условие истино
      const elseOps = compileStmt(s.else, env, funIndex, allFuns, retCount);
      return [if_((c as any).void, condOp, thenOps, elseOps)]; //делаем инструкцию одну IF
    }

    case "while": {
      const condOp = compileExprSingle(s.cond, env, funIndex, allFuns);
      const bodyOps = compileStmt(s.body, env, funIndex, allFuns, retCount); // массив команд для тела

      const loopBody: any[] = [ // список команд за 1 итерацию цикла
        br_if(1, I32Eqz(condOp)),
        ...bodyOps,
        br ? br(0) : br_if(0, i32.const(1)),
      ]; // когда завершили тело то вернулисть в начала цикла

      return [void_block([void_loop(loopBody)])]; //void_loop(loopBody) цикл, void_block чтобы br(1) мог выйти из цикла
    } 

    default:
      return [];
  }
}


//compileExprSingle это
//компилятор  выражения Funny -> один wasm выражение
function compileExprSingle(
  e: any, 
// один узел выражения. У него есть поле kind
  env: Map<string, number>,
  funIndex: Map<string, number>,
  allFuns: FunAny[]
): any {
 if (!e) return i32.const(0);
//   Если выражения нет
// Если e = null / undefined / пусто 
// на всякий случай возвращаем константу 0

  switch (e.kind) {
    case "num":
      return i32.const(e.value); //Это wasm команда положить число на стек.

    case "var": {
      const idx = env.get(e.name)!; // получаем индекс.
      return get_local(i32, idx);// прочитать локальную типа i32 и положить её на стек
    }

    case "neg": {

// e.expr — это внутреннее выражение 
// inner — wasm-код для a.
      const inner = compileExprSingle(e.expr, env, funIndex, allFuns);
      return i32.sub(i32.const(0), inner);
//       i32.const(0)  кладём 0.
// i32.sub(0, inner) -> 0 - a.
// То есть -a компилится как 0 - a.

    }

    case "bin": {
      const left = compileExprSingle(e.left, env, funIndex, allFuns);
      const right = compileExprSingle(e.right, env, funIndex, allFuns);
      const opFn = binOpMap[e.op];
      if (!opFn) throw new Error(`Unknown binary op: ${e.op}`);
      return opFn(left, right);
    }

    case "call": {
      const fIdx = funIndex.get(e.name);
      if (fIdx == null) throw new Error(`Unknown function: ${e.name}`); //если оператор неизвестный — кидаем ошибку.

      const args = (e.args ?? []).map((a: any) => // для каждого аргумента вызываем компиляцию
        compileExprSingle(a, env, funIndex, allFuns)
      );

      // делаем вызов функции по индексу, передали аргументы и результат на стек
      return call(i32, varuint32(fIdx), args);
    }

    default:
      return i32.const(0);
  }
}
