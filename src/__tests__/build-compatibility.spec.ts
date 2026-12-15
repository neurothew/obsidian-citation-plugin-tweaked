import * as path from 'path';
import * as ts from 'typescript';
import { runInNewContext } from 'vm';

describe('build compatibility with native Obsidian classes', () => {
  it('constructs the plugin when the Obsidian base class is native', () => {
    const root = path.resolve(__dirname, '../..');
    const config = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
    const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
    const source = ts.sys.readFile(path.join(root, 'src/main.ts'));
    const compiled = ts.transpileModule(source, {
      compilerOptions: { ...parsed.options, module: ts.ModuleKind.CommonJS },
    });
    // Create the base class outside Jest's TypeScript transform.
    const NativeBase = runInNewContext('(class Plugin {})');
    const exports: { default?: new () => unknown } = {};
    runInNewContext(compiled.outputText, {
      exports,
      require: (id: string) => {
        if (id === 'tslib') return require('tslib');
        if (id === 'obsidian') return { Plugin: NativeBase };
        if (id === './events' || id === 'web-worker:./worker') {
          return { default: NativeBase };
        }
        if (id === './util') {
          return { WorkerManager: NativeBase, Notifier: NativeBase };
        }
        return {};
      },
    });
    expect(() => new exports.default()).not.toThrow();
  });
});
