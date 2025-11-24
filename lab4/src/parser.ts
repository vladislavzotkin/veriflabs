import {IterationNode, MatchResult, NonterminalNode, TerminalNode} from 'ohm-js';
import { arithGrammar, ArithmeticActionDict, ArithmeticSemantics, SyntaxError } from '../../lab03';
import {Expr, NumExpr, VarExpr} from './ast';
import {arithSemantics} from "@tvm/lab03/out/calculate";

/*
словарь обработчиков
создаём объект с функциями
Внутри ключи это имена правил грамматики (Expr, MulExpr, PriExpr_num),
значения это функции, как из узла грамматики сделать наш узел

@param
node 1,2 операнд. 
ops - список операторов 

на каждом шаге новый узел делает левым  прошлый результат res.
(((A op1 B) op2 C) op3 D)   
Это левая ассоциативность
*/
export const getExprAst: ArithmeticActionDict<Expr> = {
    Expr(node1: NonterminalNode, ops: IterationNode, node2: IterationNode) {
        let res = node1.parse();
        for (let i = 0; i < ops.numChildren; i++) {
            const op = ops.child(i).sourceString; // i знак
            const num = node2.child(i).parse(); //след операнд

            res = {kind: "bin", op: op, left: res, right: num}; // текущее построенное поддерево 
        }

        return res;
    },


/*
MulExpr слой умножение/деление, есть приоритет над +/- и левая ассоциативность
*/
    MulExpr(node1: NonterminalNode, ops: IterationNode, node2: IterationNode) {
        let res = node1.parse();
        for (let i = 0; i < node2.numChildren; i++) {
            const op = ops.child(i).sourceString;
            const num = node2.child(i).parse();

            res = {kind: "bin", op: op, left: res, right: num};
        }

        return res;
    },

    // _sign минус
    //-2 это { kind:"neg", expr:{ kind:"num", value:2 } }
    PriExpr_negative(_sign, node) {
        return { kind: "neg", expr: node.parse() };
    },

    // для превращения цифры из текста в числовой узел
    PriExpr_num(node: IterationNode) {
        return {kind: "num", value: Number(node.sourceString)};
    },

    //чтобы сделать узел для имени переменной 
    //x это { kind:"var", name:"x" }
    PriExpr_var(node: IterationNode) {
        return {kind: "var", name: node.sourceString};
    },

    //скобки
    PriExpr_brackets(_leftBracket: TerminalNode, node: NonterminalNode, _rightBracket: TerminalNode) {
        return node.parse();
    },
}

//создаём контейнер семантик для грамматики
//добавляем операцию parse()
export const semantics = arithGrammar.createSemantics();
semantics.addOperation("parse()", getExprAst);

export interface ArithSemanticsExt extends ArithmeticSemantics
{
    (match: MatchResult): ArithActionsExt
}

export interface ArithActionsExt 
{
    parse(): Expr //У рез есть метод parse
}
export function parseExpr(source: string): Expr {
    const res = arithGrammar.match(source); //парсит строку грамматикой
    if (res.failed()) throw new SyntaxError();

    return semantics(res).parse(); //оборачиваем это и есть наше дерево
}


    
