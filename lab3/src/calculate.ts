import {IterationNode, MatchResult, NonterminalNode, TerminalNode} from "ohm-js";
import grammar, { ArithmeticActionDict, ArithmeticSemantics } from "./arith.ohm-bundle";
import {SyntaxError} from "./index";

export const arithSemantics: ArithSemantics = grammar.createSemantics() as ArithSemantics;


/*
@param
ops это список знаков +/-
node1 и node2 это узлы 
*/
//Словарь обработчик
const arithCalc = {
    /*
Пример: 7 - 2 + 5
node1 7
ops ["-", "+"]
node2 [2, 5]
Цикл:
res = 7

i=0: op="-", num=2 res = 7 - 2 = 5
i=1: op="+", num=5 res = 5 + 5 = 10
    */
    Expr(node1: NonterminalNode, ops: IterationNode, node2: IterationNode) {
        let res = node1.calculate(this.args.params); //значением первого узла

        for (let i = 0; i < node2.numChildren; i++) {
            const op = ops.child(i).sourceString; // берем i знак 
            const num = node2.child(i).calculate(this.args.params); // считаем i следующий кусочек

            res = op === "+" ? res + num : res - num; // обновление рез
        }

        return res;
    },

    //То же самое только ops содержит ["*","/"]
    MulExpr(node1: NonterminalNode, ops: IterationNode, node2: IterationNode) {
        let res = node1.calculate(this.args.params)

        for (let i = 0; i < node2.numChildren; i++) {
            const op = ops.child(i).sourceString;
            const num = node2.child(i).calculate(this.args.params);
            if (op === "/" && num === 0) throw new SyntaxError();

            res = op === "*" ? res * num : res / num;
        }

        return res;
    },

    //Унарный минус
    // op символ, num подвыражение справа, считаем его и возвращаем число
    PriExpr_negative(_op: IterationNode, num: NonterminalNode) {
        const n = num.calculate(this.args.params);

        return -n;
    },

    // узел с именем переменной, берем значение из объекта params
    //Not a Number
    PriExpr_var(v: IterationNode) {
        const p = this.args.params;
        const varName = v.sourceString; // имя
        if (!p[varName]) return NaN; // проверка есть ли значение 

        return p[varName];
    },

    //конвертация строкового литерала в число
    PriExpr_num(node: NonterminalNode) {
        return Number(node.sourceString);
    },


    /*
    Игнорирует символы ( и ).
    2 + (3 * 4) сначала brackets вернёт 12, потом 14
    -(2+3) внутри скобок Expr вернёт 5, затем -5.
    */
    PriExpr_brackets(_leftBrackets: TerminalNode, node: NonterminalNode, _rightBracket: TerminalNode) {
        return node.calculate(this.args.params);
    }
} satisfies ArithmeticActionDict<number | undefined>;


//добавление к дереву метод для счета выражения
arithSemantics.addOperation<Number>("calculate(params)", arithCalc);


export interface ArithActions {
    calculate(params: {[name:string]:number}): number;
} //это какие у результата будут методы 

export interface ArithSemantics extends ArithmeticSemantics
{
    (match: MatchResult): ArithActions;
    // для типобезопасности. Что мы добавили операцию calculate и возвращаем число
}
