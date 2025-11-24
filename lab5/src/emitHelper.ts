import { BufferedEmitter, c, N } from "../../wasm";

export type Fn<R> = (...args:any[]) => R;
/*
@param имя функции, кол во аргументов, тело функции в виде wasm

*/
export async function buildOneFunctionModule<R=number>(name: string, argCount: number, body: N[]): Promise<Fn<R>>
{
    const mod = c.module([
        c.type_section([
            c.func_type(Array(argCount).fill(c.i32), c.i32), 
        ]), //Описывает сигнатуру функции в Wasm какие параметры и что возвращает.
    
    c.function_section([ //Секция функций
    // здесь мы перечисляем какие функции есть в модуле и каким типом они пользуются.
        c.varuint32(0), 
    ]),
    //c.varuint32(0) это записываем число 0 в как varuint32 как целое без знака до 32 бит
    
    c.export_section([
        //Секция экспортов объявляем, какие вещи из модуля видны снаружи 
        c.export_entry(c.str_ascii(name), c.external_kind.function, c.varuint32(0)),
        //.str_ascii(name) имя, под которым снаружи будет видна
    ]),

    c.code_section([
        c.function_body([ /* no additional local variables */ ], body)]
    )]//создаём секцию кода модуля. В ней лежат тела всех функций
    );
    const emitter = new BufferedEmitter(new ArrayBuffer(mod.z));
    //создаём буфер, куда будем записывать байты будущего .wasm. mod.z — сколько байт понадобится.
    //.wasm — это бинарный формат WebAssembly
    mod.emit(emitter);
    const module = await WebAssembly.instantiate(emitter.buffer);
    //Теперь emitter.buffer — это готовый бинарный модуль (.wasm). Тут делаем экземпляр модуля и его можно
//сохранить в файл,
    const exported = module.instance.exports[name];
    return exported as Fn<R>;
//module.instance.exports — объект со всеми экспортами модуля (функции).
// name - под каким именем мы экспортировали функцию (в export_section).

 //WebAssembly умеет принимать только бинарный формат (.wasm).




//  mod = c.module([...]) эт не байты, не .wasm-файл.
// Это описание модуля:
// типы
//функции
// экспорт

//emit берем mod и запиши его как байты Wasm в буфер emitter
}