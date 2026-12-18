// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import ts from 'typescript';
import {expect, it} from 'vitest';
import {messages} from '../src/i18n/messages';

it('includes every literal interface translation key', () => {
  const missing: string[] = [];
  function walk(directory: string) {
    for (const entry of readdirSync(directory, {withFileTypes: true})) {
      const file = join(directory, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.tsx?$/.test(file)) {
        const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
        function visit(node: ts.Node) {
          if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 't' &&
              node.arguments[0] && ts.isStringLiteralLike(node.arguments[0]) &&
              !Object.hasOwn(messages, node.arguments[0].text)) {
            missing.push(file + ': ' + node.arguments[0].text);
          }
          ts.forEachChild(node, visit);
        }
        visit(source);
      }
    }
  }
  walk('src/app');
  walk('src/components');
  expect(missing).toEqual([]);
});
