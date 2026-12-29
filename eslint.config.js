import tseslint from 'typescript-eslint'
export default tseslint.config(
 {ignores:['dist/**','dist-local/**','artifacts/**','node_modules/**']},
 ...tseslint.configs.recommended,
 {rules:{'@typescript-eslint/no-unused-vars':['error',{argsIgnorePattern:'^_',varsIgnorePattern:'^_'}],'no-console':'off','no-debugger':'error','no-eval':'error'}}
)
