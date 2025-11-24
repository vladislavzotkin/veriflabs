import { Expr } from "../../lab04";

export function cost(e: Expr): number {
    switch (e.kind) {
        case "bin":
            const left = cost(e.left);
            const right = cost(e.right);

            return left + right + 1;

        case "neg":
            const curr = cost(e.expr);

            return curr + 1;

        case "var":
            return 1;

        case "num":
            return 0;
    }
}
