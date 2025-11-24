// parser.t
// главная функция: parseFunny(source: string).
//
// Даем строку с программой:
//
//   const code = 
//     main() returns x:int {
//       x = 1 + 2;
//       return x;
//     }
//   ;
//
//   const ast = parseFunny(code);
//
// Проверяет синтаксис (скобки, точки с запятой и т.п.).
// Строит AST.


// Из 4 берем перевод выражения.
// в объекты вида { kind: "num" }, { kind: "var" }
import { getExprAst } from '../../lab04';
import * as ast from './funny';
import { FunnyError } from './index';
import grammar, { FunnyActionDict } from './funny.ohm-bundle';
import { MatchResult, Semantics } from 'ohm-js';


// semantics(...) — это объект, который умеет делать .parse().
export interface FunnySemanticsExt extends Semantics {
  (match: MatchResult): FunnyActionsExt;
}

// У этого объекта есть метод parse(), который вернёт ast.Module (всю программу).
interface FunnyActionsExt {
  parse(): ast.Module;
}

// getFunnyAst нужен чтобы переводить текст в объекты 
// Это набор функций, который:
//  - если правило Module то делаем объект модуля
//  - если FunctionDef то делаем объект функции
//  - если Block то делаем объект блока

export const getFunnyAst: FunnyActionDict<any> = {
  ...getExprAst, // обработчики выражений Expr, MulExpr

  //Модуль — это одна или несколько функций подряд
  //
  // Пример:
  //   sum(a:int, b:int) returns r:int { }
  //   main() returns x:int {  }
  //
  // В результате объект:
  //   {
  //     type: "module",
  //     functions: [ AST_функции_1, AST_функции_2,  ]
  //   }


  Module(funs) {
    // Массив функций (AST каждой функции)
    const functions: any[] = [];

    // Пробегаем по всем дочерним элементам (FunctionDef)

    // funs.numChildren — кол во функций.
    // funs.child(i) — i-я функция.
    for (let i = 0; i < funs.numChildren; i++) {
      // .parse() — это сделать AST этой функции
      const funAst = funs.child(i).parse();

      // Кладём AST в массив
      functions.push(funAst);
    }

    // Возвращаем как объект-модуль
    return {
      type: 'module',
      functions, 
    } as ast.Module;
  },

  // FunctionDef

  // Пример текста:
  //
  //   sum(a:int, b:int) returns r:int uses t:int {
  //     t = a + b;
  //     r = t;
  //   }
  //
  // Разберём по частям:
  //   ident -> имя функции (sum)
  //   ParamList? -> параметры (a:int, b:int)
  //   RetTypes  -> что возвращает (returns r:int)
  //   Uses?  -> локальные переменные (uses t:int)
  //   FunBody -> тело 
  //
  // В AST:
  // {
  //   type: "fun",
  //   name: "sum",
  //   parameters: [{name:"a"}, {name:"b"}],
  //   returns: [{name:"r"}],
  //   locals: [{name:"t"}],
  // }
  FunctionDef(
    id,       
    _lpar,     // символ (
    paramsOpt, // параметры или пусто
    _rpar,     // символ )
    rets,      
    usesOpt,   
    body       
  ) {
    
    // Если paramsOpt пустой, параметров нет
    // Если нет, то paramsOpt дает массив параметров
    const parameters =
      paramsOpt.numChildren === 0 ? [] : paramsOpt.child(0).parse();

    // rets соответсвтует типу RetTypes и вернет список параметров
    const returns = rets.parse();

    // для локальных
    const locals =
      usesOpt.numChildren === 0 ? [] : usesOpt.child(0).parse();

    // тело
    const funBody = body.parse();

    // Собираем объект функции
    return {
      type: 'fun',
      name: id.sourceString, // идентификатор
      parameters,            // массив параметров
      returns,               
      locals,                
      body: funBody,         // блок команд то что { }. Если тело Block то стрим AST этого блока
    } as any;
  },

  // ---------- RetTypes ----------
  //
  // RetTypes = "returns" ParamList
  //
  // Примеры:
  //   returns r:int
  //   returns a:int, b:int
  //
  // Нам слово "returns" не важное, важно только список имён.
  RetTypes(_retTok, params) {
    // params.parse() вернёт массив {type:"param", name: }
    return params.parse();
  },

  // ---------- Uses ----------
  //
  // Uses = ("uses" | "locals") ParamList
  //
  // Примеры:
  //   uses t:int
  //   locals x:int, y:int
  //
  // Опять же: "uses"/"locals" не важно, важен список имён.
  Uses(_kw, params) {
    return params.parse();
  },


  // Тело функции Block
  FunBody(x) {
    return x.parse(); // вызывает обработчик и построит объект block
  },

  // Когда тело  без { },
  // мы оборачиваем её в Block.
  //
  //   main() returns x:int
  //     x = 1;
  //
  // Станет в AST:
  //   body = { type:"block", statements:[ {type:"assign", } ] }
  FunBody_stmtBody(stmt) {
    return {
      type: 'block',
      statements: [stmt.parse()],
    } as any;
  },

  

  //Список параметров
  // Превращаем в массив: [{name:"a"},]
  ParamList(list) {
    const it = list.asIteration(); // способ пройти по списку
    const res: any[] = [];
    for (let i = 0; i < it.numChildren; i++) {
      res.push(it.child(i).parse());
    }
    return res;
  },

  
  //id имя, colon это :, и тип
  //Описание как выглядит один параметр 
  Param(id, _colon, _type) {
    return {
      type: 'param',
      name: id.sourceString,
    } as ast.ParameterDef;
  },

 
  //   {
  //     x = 1;
  //     y = x + 2;
  //   }

  //  AST:
  //   {
  //     type: "block",
  //     statements: [ AST первой команды, AST второй ]
  //   }

  //lb - {, stmts - все строки внутри, rb - }
  Block(_lb, stmts, _rb) {
    const statements: any[] = [];
    for (let i = 0; i < stmts.numChildren; i++) {
      statements.push(stmts.child(i).parse());
    }
    return {
      type: 'block',
      statements,
    } as any;
  },

  // Одна строчка кода, может быть:
  // Stmt обертка которая отбрасывает ;
  // Stmt =
  //   Assign ";"   --assign присваивание 
  // | Return ";"   --return
  // | If           --if
  // | While        --while
  // | Block        --block
  //

  Stmt_assign(a, _semi) {
    return a.parse();
  },
  Stmt_return(r, _semi) {
    return r.parse();
  },
  Stmt_if(i) {
    return i.parse();
  },
  Stmt_while(w) {
    return w.parse();
  },
  Stmt_block(b) {
    return b.parse();
  },

  // Lhs (левая часть присваивания до =)
  //
  // Lhs = NonemptyListOf<ident, ","> в грамматике
  //
  // Примеры:
  //   x
  // В AST превращаем в массив строк ["x"] 
  Lhs(list) {
    const it = list.asIteration();
    const res: string[] = [];
    for (let i = 0; i < it.numChildren; i++) {
      res.push(it.child(i).sourceString);
    }
    return res;
  },

  // ExprList (список выражений справо =) 
  //
  // ExprList = NonemptyListOf<Expr, ","> в граматике (минимум одно выражения разделитель запятая)
  
  ExprList(list) {
    const it = list.asIteration();
    const res: any[] = [];
    for (let i = 0; i < it.numChildren; i++) {
      res.push(it.child(i).parse());
    }
    return res;
  },

//Присваивание
  // Assign = Lhs "=" ExprList в граматике Lhs имена переменных
  //
  // Примеры:
  //   x, y = 1, 2
  //
  // В AST:
  //   {
  //     type: "assign",
  //     lhs: ["x", "y"],
  //     rhs: [ AST(1), AST(2) ]
  //   }
  Assign(lhs, _eq, rhs) {
    return {
      type: 'assign',
      lhs: lhs.parse(),
      rhs: rhs.parse(),
    } as any;
  },

  // ---------- Return ----------
  //
  // Return = "return" ExprList? может быть список выражений или нет

  //   return a, b
  //
  // В AST:
  //   { type: "return", values: [expr1, expr2] } // "return a, b"
  Return(_retTok, exprsOpt) {
    if (exprsOpt.numChildren === 0) { // случай просто return 
      return {
        type: 'return',
        values: [],
      } as any;
    }
    return {
      type: 'return',
      values: exprsOpt.child(0).parse(), //запуск обработчика ExprList (вернет массив выражений)
    } as any;
  },

  
  //
  // If = "if" "(" Cond ")" Stmt "else" Stmt
  //
  // Пример:
  //   if (x > 0)
  //     y = 1;
  //   else
  //     y = 2;
  //
  // В AST:
  //   {
  //     type: "if",
  //     cond: AST условия,
  //     then: AST команды тогда,
  //     else: AST команды иначе
  //   } thenStmt - команды после if или else
  If(_ifTok, _lp, cond, _rp, thenStmt, _elseTok, elseStmt) {
    return {
      type: 'if',
      cond: cond.parse(),
      then: thenStmt.parse(),
      else: elseStmt.parse(),
    } as any;
  },

  
  //
  // While = "while" "(" Cond ")" Stmt
  //  body команда после wwhile может быть блок {} 
  While(_whileTok, _lp, cond, _rp, body) {
    return {
      type: 'while',
      cond: cond.parse(),
      body: body.parse(),
    } as any;
  },

  // Вызовы функций
  // Вызов функции должен быть как число или переменная, f(1) такое же выражение как и 5 ли х
  //PriExpr += CallExpr к выражениям (число или скобки и тд) добавляем еще вариант - выызов функции
  PriExpr_call(c) {
    return c.parse(); //здесь обращаемся к CallExpr
  },


   //ArgList = NonemptyListOf<Expr, ","> минимум одно выражение
  ArgList(list) { //список аргументов функции
    const it = list.asIteration();
    const res: any[] = [];
    for (let i = 0; i < it.numChildren; i++) {
      res.push(it.child(i).parse());
    }
    return res;
  },

  //id.sourceString имя, argsOpt узел аргументов
  CallExpr(id, _lp, argsOpt, _rp) {
    const args = // если скобки пустые или вернем arg list аргуметов 
      argsOpt.numChildren === 0 ? [] : argsOpt.child(0).parse();
    return {
      kind: 'call',
      name: id.sourceString,
      args,
    } as any;
  },

  // Условия для двух случаев
  //
  // Cond =
  //   Expr relop Expr  --rel
  // | Expr             --justExpr
  //
  
  //a,b левое и правое подвыражение
  Cond_rel(a, op, b) {
    return {
      kind: 'bin',
      op: op.sourceString,
      left: a.parse(),
      right: b.parse(),
    } as any;
  },

  Cond_justExpr(e) { //условие без знаков == <= и тп
    return e.parse();
  },
};


// Делаем объект semantics для нашей грамматики Funny
export const semantics: FunnySemanticsExt =
  grammar.Funny.createSemantics() as FunnySemanticsExt;

// Когда вызываем parse Ohm смотрит на граматику, заходит в нужный обработчик и собирает который AST
semantics.addOperation('parse()', getFunnyAst);


//принимает строку с программой, вернет модуль 
export function parseFunny(source: string): ast.Module {
  let mres: MatchResult;

  // Пробуем распарсить строку как Module, берем граматику языка Funny
  try {
    mres = grammar.Funny.match(source, 'Module');
  } catch {
    mres = grammar.Funny.match(source);
  }

  // Если в синтаксисе ошибка.
  if (mres.failed()) {
    throw new FunnyError('Syntax error', 'SyntaxError');
  }

  // делаем AST:
  // semantics(mres) — берёт результат парсинга
  // .parse() по правилам собирает объект
  //   { type: "module", functions: [] }
  const mod = semantics(mres).parse();


  // Map имя функции -> объект функции
  const funMap = new Map<string, any>();

  // Проходим по всем функциям
  for (const f of mod.functions ?? []) {
    // Если такая функция уже есть — ошибка или кладем в мапу
    if (funMap.has(f.name)) {
      throw new FunnyError(
        Function redeclaration: ${f.name},
        'functionRedeclaration'
      );
    }
    funMap.set(f.name, f);
  }

  // Теперь для каждой функции проверяем:
  // переменные
  // return
  // вызовы функций и тп
  for (const f of mod.functions ?? []) {
    checkFunctionSemantics(f, funMap);
  }
  return mod;
}

// f одна функция и funMap их карта 
function checkFunctionSemantics(f: any, funMap: Map<string, any>) {
  // Достаём имена параметров если есть берем иначе пустой массив
  const params: string[] = (f.parameters ?? []).map((p: any) => p.name);
  // Имена returns
  const rets: string[] = (f.returns ?? []).map((p: any) => p.name);
  // Имена локальных переменных
  const locals: string[] = (f.locals ?? []).map((p: any) => p.name);

  // Список имён не должен содержать повторы
  ensureNoDuplicates(params, 'paramRedeclaration');
  ensureNoDuplicates(rets, 'returnRedeclaration');
  ensureNoDuplicates(locals, 'localRedeclaration');

  // Параметры не могут совпадать с returns.
  for (const n of params) { //цикл по именам
    if (rets.includes(n)) { // если один параметр также то ошибка 
      throw new FunnyError(
        Return redeclaration by param: ${n},
        'returnRedeclaration'
      );
    }
  }

  // Локальные не могут совпадать с параметрами и returns.
  for (const n of locals) {
    if (params.includes(n)) {
      throw new FunnyError(
        Local redeclaration by param: ${n},
        'localRedeclaration'
      );
    }
    if (rets.includes(n)) { //Если имя локальной совпало с именем return переменной 
      throw new FunnyError(
        Local redeclaration by return: ${n},
        'localRedeclaration'
      );
    }
  }

  // env — множество имён, которые можно использовать в теле функции
  //Берем три массива в один без повторов чтобы при взятии переменной не использовать не объявленную
  const env = new Set<string>([...params, ...rets, ...locals]);

  // Обходим тело функции.
  if (f.body) {
    const retCount = rets.length; // кол во значений должна вернуть функция 
    walkStmt(f.body, env, funMap, retCount); // обходим все команды внутри функции
  }
}

// Проверка нет повтора имён в одном месте.
// names сам список и code ошибки
function ensureNoDuplicates(names: string[], code: string) {
  const seen = new Set<string>(); // сет уже увиденных имен
  for (const n of names) { // цикл по именам и проверка на повтор
    if (seen.has(n)) {
      throw new FunnyError(Redeclaration: ${n}, code);
    }
    seen.add(n); // иначе добавили
  }
}

// Обход операторов блоки, присваивания, return, if, while.
function walkStmt(
  s: any, // любая команда оператора
  env: Set<string>, // переменные
  funMap: Map<string, any>, 
  retCount: number // кол во значений вернуть
) {
  if (!s) return;


  switch (s.type) {
    case 'block':
      // обрабатываем каждую команду внутри. 
      //s.statements — массив всех строчек внутри блока 
      for (const st of s.statements ?? []) {
        walkStmt(st, env, funMap, retCount); //по очереди проверяем каждую строчку
      }
      return;

    case 'assign': {
      //s.lhs — левая часть присваивания 
      const lhs: string[] = s.lhs ?? [];

      // Слева не должно быть повторов
      ensureNoDuplicates(lhs, 'localRedeclaration');

      // Все имена слева должны быть объявлены.
      for (const name of lhs) {
        if (!env.has(name)) {
          throw new FunnyError(
            Undeclared local assignment: ${name},
            'undeclaredLocalAssignment'
          );
        }
      }

      // Считаем, сколько значений дают выражения справа.
      const rhs: any[] = s.rhs ?? []; //s.rhs — правая часть присваивания 
      let totalRhs = 0;
      for (const e of rhs) {
        totalRhs += exprArity(e, env, funMap);
      }

      // Количество значений справа должно совпадать с количеством имён слева.
      if (totalRhs !== lhs.length) {
        throw new FunnyError(
          Assignment count mismatch: expected ${lhs.length}, got ${totalRhs},
          'returnMismatch'
        );
      }
      return;
    }

    case 'return': {
      const values = s.values ?? [];
      let total = 0;
      for (const e of values) {
        total += exprArity(e, env, funMap);
      }

      // Проверяем, что return возвращает столько значений,
      // сколько описано в return у функции.
      if (total !== retCount) {
        throw new FunnyError(
          Return count mismatch: expected ${retCount}, got ${total},
          'returnMismatch'
        );
      }
      return;
    }

    case 'if':
      // Условие if должно возвращать 1 значение.
      //s.cond само условие
      if (exprArity(s.cond, env, funMap) !== 1) {
        throw new FunnyError(
          Condition must be single-valued,
          'returnMismatch'
        );
      }
      walkStmt(s.then, env, funMap, retCount); //проверка then и else
      if (s.else) {
        walkStmt(s.else, env, funMap, retCount);
      }
      return;

    case 'while':
      // То же для while.
      if (exprArity(s.cond, env, funMap) !== 1) {
        throw new FunnyError(
          Condition must be single-valued,
          'returnMismatch'
        );
      }
      walkStmt(s.body, env, funMap, retCount);
      return;

    default:
      return;
  }
}

// exprArity сколько значений возвращает выражение
function exprArity(
  e: any,
  env: Set<string>,
  funMap: Map<string, any>
): number {
  if (!e) return 0; // значит нет выражения

  switch (e.kind) { 
    case 'num':
      // Число - одно значение
      return 1;

    case 'var':
      // Переменная - проверяем, что она объявлена
      if (!env.has(e.name)) {
        throw new FunnyError(
          Undeclared local access: ${e.name},
          'undeclaredLocalAccess'
        );
      }
      return 1;

    case 'neg': {
      // Унарный
      const a = exprArity(e.expr, env, funMap);
      if (a !== 1) { // только 1 можно 
        throw new FunnyError(
          Multiple return values are not allowed in unary expression,
          'returnMismatch'
        );
      }
      return 1;
    }

    case 'bin': {
      // Бинарное: a + b
      const l = exprArity(e.left, env, funMap);
      const r = exprArity(e.right, env, funMap);
      if (l !== 1 || r !== 1) { //каждая сторона подвыражений 1 рез дает
        throw new FunnyError(
          Multiple return values are not allowed in binary expression,
          'returnMismatch'
        );
      }
      return 1;
    }

    case 'call': {
      // Вызов функции
      const f = funMap.get(e.name);
      if (!f) { // если функции нет 
        throw new FunnyError(
          Undeclared function call: ${e.name},
          'undeclaredFunctionCall'
        );
      }

      // Считаем, сколько значений дают аргументы.
      //e.args список аргументов
      let actual = 0; // кол во их
      for (const a of e.args ?? []) {
        actual += exprArity(a, env, funMap);
      }


      const expected = (f.parameters ?? []).length; // f.parameters список параметров функции
      if (actual !== expected) {
        throw new FunnyError(
          Argument mismatch in call ${e.name}: expected ${expected}, got ${actual},
          'argumentMismatch'
        );
      }

      // Сколько значений возвращает эта функция
      return (f.returns ?? []).length;
    }

    default:
      return 1;
  }
}