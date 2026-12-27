// Lets a test load files that import each other without ".ts", with stand-ins for what needs a server.
// Import this first, then load the file under test with await import().
import { AsyncLocalStorage } from "node:async_hooks";
import { registerHooks } from "node:module";

globalThis.AsyncLocalStorage = AsyncLocalStorage; // as Next's server does, before its request storage loads

const js = (code) => `data:text/javascript,${encodeURIComponent(code)}`;
const STAND_INS = {
  "./db": js("export const db = globalThis.testDb;"),
  "./next": js("export const auth = async () => globalThis.testSession;"),
  "next/headers": js("export const headers = async () => new Headers(globalThis.testHeaders);"),
  "next/navigation": js(`
    export const unauthorized = () => { throw new Error("401"); };
    export const forbidden = () => { throw new Error("403"); };`),
};

registerHooks({
  resolve(specifier, context, next) {
    if (STAND_INS[specifier]) return { url: STAND_INS[specifier], shortCircuit: true };
    const ours = !context.parentURL?.includes("/node_modules/");
    if (specifier === "next/server" || (ours && specifier.startsWith("next/dist/"))) return next(`${specifier}.js`, context);
    if (/^\.\/[\w-]+$/.test(specifier) && context.parentURL?.includes("/src/")) return next(`${specifier}.ts`, context);
    return next(specifier, context);
  },
});
