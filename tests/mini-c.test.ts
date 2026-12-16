import assert from 'node:assert/strict';
import { compileAndRunC } from '../src/lib/mini-c.ts';

function succeeds(name: string, source: string, expected: string) {
  const result = compileAndRunC(source);
  assert.equal(result.exitCode, 0, `${name}: ${result.diagnostics.join(', ')}`);
  assert.equal(result.output, expected, name);
}

succeeds('if/else', '#include <stdio.h>\nint main(){ int age=20; if(age>=18){ printf("adult"); } else { printf("minor"); } return 0; }', 'adult');
succeeds('for loop', 'int main(){ int i; for(i=1;i<=3;i++){ printf("%d",i); } return 0; }', '123');
succeeds('while loop', 'int main(){ int i=0; while(i<3){ i++; } printf("%d",i); return 0; }', '3');

const input = compileAndRunC('int main(){ int age; scanf("%d", &age); if(age>=18){ puts("adult"); } return 0; }');
assert.deepEqual(input.inputRequest?.variables, ['age']);
assert.equal(compileAndRunC('int main(){ int age; scanf("%d", &age); if(age>=18){ puts("adult"); } return 0; }', ['21']).output, 'adult\n');

const arrays = compileAndRunC('int main(){ int values[2]; values[0]=1; return 0; }');
assert.equal(arrays.diagnosticKind, 'unsupported');
assert.match(arrays.diagnostics[0], /arrays/i);

const syntax = compileAndRunC('int main(){ int x = 1 return 0; }');
assert.equal(syntax.diagnosticKind, 'syntax');

console.log('PASS Mini C compatibility and diagnostic tests');
