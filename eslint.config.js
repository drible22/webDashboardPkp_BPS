import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    rules: {
      // Pola memuat data lewat useEffect (setLoading/setData di dalam effect)
      // adalah pola standar aplikasi ini; aturan ini menandainya sebagai anti-pattern.
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  {
    // Berkas backend dijalankan pada Node.js.
    files: ['backend/**/*.js'],
    languageOptions: {
      globals: { ...globals.node },
    },
  },
])
