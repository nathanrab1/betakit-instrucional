/**
 * “testar na bancada” on the module cards. Inside the map, the cards page sends this message to the makerspace,
 * which walks the avatar to the bench and passes it on to the bench page. Outside the map, the cards link to the
 * bench with `?testar=<module id>` instead.
 */
export const BENCH_TEST_MESSAGE = 'betakit:bench-test';
export const BENCH_TEST_PARAM = 'testar';

export type BenchTestMessage = { type: typeof BENCH_TEST_MESSAGE; module: string };

/** The module id in a received message, or null when the message is not a bench test. */
export function readBenchTest(data: unknown): string | null {
	if (typeof data !== 'object' || data === null) {
		return null;
	}

	const message = data as Record<string, unknown>;
	return message.type === BENCH_TEST_MESSAGE && typeof message.module === 'string' && message.module.length <= 40
		? message.module
		: null;
}
