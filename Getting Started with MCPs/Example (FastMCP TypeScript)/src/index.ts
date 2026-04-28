import { FastMCP, UserError } from 'fastmcp'
import { z } from 'zod'

const operandSchema = z
	.number()
	.int()
	.describe('An integer operand. Fractional values are rejected.')

const binaryIntegerParameters = z.object({
	a: operandSchema.describe('The first integer operand.'),
	b: operandSchema.describe('The second integer operand.'),
})

const calculationAnnotations = {
	readOnlyHint: true,
	destructiveHint: false,
	idempotentHint: true,
	openWorldHint: false,
} as const

const server = new FastMCP({
	name: 'Simple Calculator',
	version: '1.0.0',
})

server.addTool({
	name: 'add_integers',
	description: 'Add two integers and return their integer sum.',
	parameters: binaryIntegerParameters,
	annotations: {
		...calculationAnnotations,
		title: 'Add Integers',
	},
	execute: async ({ a, b }) => {
		return JSON.stringify({ operation: 'add', a, b, result: a + b })
	},
})

server.addTool({
	name: 'multiply_integers',
	description: 'Multiply two integers and return their integer product.',
	parameters: binaryIntegerParameters,
	annotations: {
		...calculationAnnotations,
		title: 'Multiply Integers',
	},
	execute: async ({ a, b }) => {
		return JSON.stringify({ operation: 'multiply', a, b, result: a * b })
	},
})

server.addTool({
	name: 'subtract_integers',
	description: 'Subtract the second integer from the first integer.',
	parameters: z.object({
		a: operandSchema.describe('The integer to subtract from.'),
		b: operandSchema.describe('The integer to subtract.'),
	}),
	annotations: {
		...calculationAnnotations,
		title: 'Subtract Integers',
	},
	execute: async ({ a, b }) => {
		return JSON.stringify({ operation: 'subtract', a, b, result: a - b })
	},
})

server.addTool({
	name: 'divide_integers',
	description:
		'Divide the first integer by the second integer and return an integer quotient plus integer remainder.',
	parameters: z.object({
		a: operandSchema.describe('The integer dividend.'),
		b: operandSchema.describe('The non-zero integer divisor.'),
	}),
	annotations: {
		...calculationAnnotations,
		title: 'Divide Integers',
	},
	execute: async ({ a, b }) => {
		if (b === 0) {
			throw new UserError('Cannot divide by zero.')
		}

		const quotient = Math.trunc(a / b)
		const remainder = a % b

		return JSON.stringify({
			operation: 'divide',
			dividend: a,
			divisor: b,
			quotient,
			remainder,
		})
	},
})

const port = Number.parseInt(process.env.PORT ?? '8090', 10)

if (!Number.isInteger(port) || port < 1 || port > 65535) {
	throw new Error('PORT must be an integer between 1 and 65535.')
}

await server.start({
	transportType: 'httpStream',
	httpStream: {
		port,
		endpoint: '/mcp',
		stateless: true,
	},
})

console.log(`Simple Calculator MCP listening at http://localhost:${port}/mcp`)
