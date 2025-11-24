/*
Вводим строку.
Парсим по грамматике из лабы 3.
Если строка не подходит правилам кидаем SyntaxError.
Если всё ок получаем внутреннее дерево Ohm (MatchResult).
Переводим во своё.
Семантика parse() (в parser.ts) переводит Ohm-дерево в наше AST:
num(value) — число
var(name) — переменная
neg(expr) — унарный минус
bin(op, left, right) — бинарная операция + - * /
Expr — общий тип. Это объединение вариантов:
число,переменная, унарный минус, бинарная операция
*/
export type Expr = NumExpr | VarExpr | NegativeExpr | OperationExpr;

/*
NumExpr узел число.
num — метка типа
value — число
*/
export interface NumExpr {
    kind: "num";
    value: number;
}

// VarExpr узел переменная.
// name — имя переменной
export interface VarExpr {
    kind: "var";
    name: string;
}

/*
NegativeExpr узел унарный минус.
expr подвыражение, к которому применяется минус
*/
export interface NegativeExpr {
    kind: "neg";
    expr: Expr;
}

/*
OperationExpr узел операция
op какой оператор 
left, right левое и правое подвыражения
*/
export interface OperationExpr {
    kind: "bin";
    op: "+" | "-" | "*" | "/";
    left: Expr;
    right: Expr;
}