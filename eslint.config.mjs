import parser from '@babel/eslint-parser';

export default [
  { ignores: ['.next/**', '.agents/**', '.private-*/**', '.taste-skill/**', 'public/**'] },
  ...['ts', 'tsx', 'mjs'].map((ext) => ({
    files: ['**/*.' + ext],
    languageOptions: {
      parser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          babelrc: false,
          configFile: false,
          parserOpts: { plugins: ext === 'tsx' ? ['typescript', 'jsx'] : ['typescript'] },
        },
      },
    },
    rules: {
      'no-debugger': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-async-promise-executor': 'error',
      'no-unsafe-finally': 'error',
      'no-unreachable': 'error',
      'no-dupe-keys': 'error',
      'no-duplicate-case': 'error',
      'no-cond-assign': 'error',
      'no-self-assign': 'error',
      'no-constant-binary-expression': 'error',
      'no-useless-catch': 'error',
      'no-fallthrough': 'error',
      'no-sparse-arrays': 'error',
      'no-extra-boolean-cast': 'error',
    },
  })),
];
