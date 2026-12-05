// Kjører testene i terminalen:  npm test  (eller  node kjor-tester.js)
import { kjorTester } from './regel-tester.js';

const { feil } = kjorTester((tekst, ok) => console.log(ok ? tekst : `\x1b[31m${tekst}\x1b[0m`));
process.exitCode = feil ? 1 : 0;
