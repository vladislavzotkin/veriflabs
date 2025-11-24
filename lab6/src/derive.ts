import { Expr } from "../../lab04";

//varName по какой переменной берем произв
export function derive(e: Expr, varName: string): Expr
{
    switch(e.kind) { //тип узла
        case "bin":
            const left = derive(e.left, varName); //,рекурсивно берем производ от левого и правого подвыражения
            const right = derive(e.right, varName);

            switch (e.op) { // тип оператора 
                case "+":
                case "-":
                    return expand(simplify({kind: "bin", op: e.op, left: left, right: right}));


                // left это A', rightэто B'.
                // leftExpr = A' * B      
                // rightExpr = A * B'
                case "*":
                    const leftExpr = {kind: "bin", op: "*", left: left, right: e.right};
                    const rightExpr = {kind: "bin", op: "*", left: e.left, right: right};

                    return expand(simplify({kind: "bin", op: "+", left: leftExpr, right: rightExpr} as Expr));

                    //rightUpExpr это A * B'.
                   // leftUpExpr это выражение A' * B.
                  // upExpr — это выражение A' * B − A * B'.
                 // bottomExpr — это B * B.
                case "/":
                    const leftUpExpr = {kind: "bin", op: "*", left: left, right: e.right};
                    const rightUpExpr = {kind: "bin", op: "*", left: e.left, right: right};
                    const upExpr = {kind: "bin", op: "-", left: leftUpExpr, right: rightUpExpr};

                    const bottomExpr = {kind: "bin", op: "*", left: e.right, right: e.right};

                    //возвращаем полное выражение
                    return expand(simplify({kind: "bin", op: "/", left: upExpr, right: bottomExpr as Expr} as Expr));
            }

        case "num":
            return {kind: "num", value: 0}; // для числа это 0

        case "neg":
            //derive(e.expr, varName)} сама произв
            return expand(simplify({kind: "neg", expr: derive(e.expr, varName)} as Expr));

        case "var":
            //Если узел просто переменная и если та же переменная по которой произв то 1 иначе 0
            return e.name === varName ? {kind: "num", value: 1} : {kind: "num", value: 0};
    }
}

// для упрощения 
function simplify(e: Expr): Expr {
    switch (e.kind) { // берем тип узла
        case "bin":
            const left = simplify(e.left); //рекурсивно упрощаем левое и правое подвыражение 
            const right = simplify(e.right);

            if (left.kind === "num" && right.kind === "num") { // если левая и правая часть число
                switch (e.op) { // тип оператора 
                    case "+": // возврат результата
                        return {kind: "num", value: left.value + right.value};

                    case "-":
                        const res = left.value - right.value;
                        if (res < 0) { // если < 0 делаем узел neg и модуль
                            return { kind: "neg", expr: { kind: "num", value: Math.abs(res) } };
                        }

                        return { kind: "num", value: res };

                    case "*":
                        const prod = left.value * right.value;
                        if (prod < 0) {
                            return { kind: "neg", expr: { kind: "num", value: Math.abs(prod) } };
                        }

                        return { kind: "num", value: prod };

                    case "/":
                        const div = left.value / right.value;
                        if (div < 0) {
                            return { kind: "neg", expr: { kind: "num", value: Math.abs(div) } };
                        }

                        return { kind: "num", value: div };
                }
            }

            // если не оба операнда не числа 
            switch (e.op) {
                case "+":
                case "-":
                    if (e.op == "-" && isZero(left) && !isZero(right)) { // если - и слева 0 и справа не 0
                        if (right.kind === "bin" && (right.op === "*" || right.op === "/")) { // если правая часть это бинарная операция 
                            // 0 - (выражение с * или /)
                            if (right.left.kind === "neg" && right.right.kind != "neg") { //случай на минус в левой части 

                       // 0 - ( -x * y )
                        // right (-x) * y
                        // right.left — neg(x)
                        // right.right — y
                        // right.left.expr — то что внутри neg. Тут минус внутри и снаружи перемножаются
                
                                return {kind: "bin", op: right.op, left: right.left.expr, right: right.right};
                            }

                            if (right.left.kind != "neg" && right.right.kind === "neg") { // Если в правой части 
                                return {kind: "bin", op: right.op, left: right.left, right: right.right.expr};
                            }
                        }
                        return {kind: "neg", expr: right}; // иначе neg 
                    }

                    if (isZero(left)) { // проверки если слева и справа ноль (x - 0) = x
                        return right;
                    }

                    if (isZero(right)) {
                        return left;
                    }

                    return {kind: "bin", op: e.op, left: left, right: right};

                case "*":
                    if (isZero(left) || isZero(right)) { // если левая и правая 0
                        return {kind: "num", value: 0}; //все выражение 0
                    }

                    if (isOne(left)) { // проверки на левое и правое выражение на 1
                        return right;
                    }

                    if (isOne(right)) {
                        return left;
                    }

                    return {kind: "bin", op: e.op, left: left, right: right};

                case "/":
                    if (isZero(left)) { // проверка если числитель 0
                        return {kind: "num", value: 0};
                    }

                    if (isOne(right)) { // Если знакменатель 1
                        return left;
                    }

                    return {kind: "bin", op: e.op, left: left, right: right};
            }

        case "neg":
            //e.expr выражение внутри
            const curr = simplify(e.expr); // упростили то что внутри 

            if (isZero(curr)) { // если это выраженеи 0 то 0
                return {kind: "num", value: 0};
            }

            if (curr.kind === "neg") { //если внутри еще минус 
                return curr.expr; //возврат то что внутри второго минуса
            }

            return {kind: "neg", expr: curr};

        case "num": //узлы число и переменная, возвращаем как есть
        case "var":
            return e;
    }
}


// expand — раскрывать скобки, распределять умножение по сложению/вычитанию
// (a + b) * c это a * c + b * c
function expand(e: Expr): Expr {
    switch (e.kind) { // тип определим 
        case "bin":
            const left = expand(e.left); // рекурсивно вызвали для подвыражений 
            const right = expand(e.right);
            if (e.op === "*") { // Если умножение 
                // Cлучай (a +/- b) * c
                if (left.kind === "bin" && (left.op == "+" || left.op == "-")) {
                    // если слева бинарное выражение 
                    return {
                        kind: "bin", // тип и знак те же
                        op: left.op,
                        left: expand({kind: "bin", op: "*", left: left.left, right: right}),
                        right: expand({kind: "bin", op: "*", left: left.right, right: right})
                    };
                }

                //Cлучай c * (a +/- b)
                if (right.kind === "bin" && (right.op == "+" || right.op == "-")) { // теперь если правая часть бинарная 
                    return {
                        kind: "bin",
                        op: right.op,
                        left: expand({kind: "bin", op: "*", left: left, right: right.left}),
                        right: expand({kind: "bin", op: "*", left: left, right: right.right})
                    };
                }
            }

            return {kind: "bin", op: e.op, left: left, right: right}; // если * но ни слева ни справа нет +/-

        case "neg": //сначала раскрыли * внутри, и возвращаем минус над раскрытым выражением
            const curr = expand(e.expr);

            return {kind: "neg", expr: curr};

        case "num":
        case "var":
            return e;
    }
}

function isZero(e: Expr): boolean {
    switch (e.kind) { // тип узла
        case "bin":
            const left = isZero(e.left); //проверка на левую и правую часть на 0
            const right = isZero(e.right);

            switch (e.op) { // тип операции 
                case "*":
                case "/":
                    return left || right; // Если одна сторона 0, все 0

                case "+":
                case "-":
                    return left && right; // если оба
            }

        case "var": // переменная сама по себе не считается 0
            return false;

        case "num": // если число 0
            return e.value === 0;

        case "neg": // 0 если внутреннее выражение 0
            return isZero(e.expr);
    }
}

function isOne(e: Expr): boolean  {
    switch (e.kind) {
        case "bin":
            const left = isOne(e.left);
            const right = isOne(e.right);

            switch (e.op) {
                case "*":
                case "/":
                    return left && right; // левая и правая 1 тогда 1

                default:
                    return false; 
            }

        case "var":
            return false;

        case "num":
            return e.value === 1;

        case "neg":
            return false;
    }
}

