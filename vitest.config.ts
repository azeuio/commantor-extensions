import { defineConfig } from 'vitest/config'

export default defineConfig({
    resolve: {
        tsconfigPaths: true
    },
    test: {
        // Use Vitest's own globals explicitly through imports
        globals: false,

        // Test environment
        environment: 'node',

        // Test file patterns
        include: ['tests/**/*.{test,spec}.{js,ts,jsx,tsx}'],

        // Clear mocks between tests
        clearMocks: true,

        // Restore spies between tests
        restoreMocks: true,

        // Disable parallelism if debugging issues
        // fileParallelism: false,

        // Enable test coverage
        coverage: {
            provider: 'v8',
            reporter: ['text', 'html'],
            exclude: [
                'node_modules/',
                'dist/',
                '**/*.d.ts',
                '**/*.config.*'
            ]
        }
    }
})
