/**
 * Packs an audio buffer's first channel as a WAV file: 16-bit PCM, mono, at the buffer's own sample rate. Browsers
 * cannot make MP3 by themselves, and WAV needs no library and plays everywhere.
 */
export function encodeWav(buffer: AudioBuffer): Blob {
	const samples = buffer.getChannelData(0);
	const rate = buffer.sampleRate;
	const bytes = samples.length * 2;
	const view = new DataView(new ArrayBuffer(44 + bytes));
	const text = (offset: number, value: string): void => {
		for (let index = 0; index < value.length; index += 1) {
			view.setUint8(offset + index, value.charCodeAt(index));
		}
	};

	text(0, 'RIFF');
	view.setUint32(4, 36 + bytes, true);
	text(8, 'WAVE');
	text(12, 'fmt ');
	view.setUint32(16, 16, true);
	view.setUint16(20, 1, true); // PCM
	view.setUint16(22, 1, true); // mono
	view.setUint32(24, rate, true);
	view.setUint32(28, rate * 2, true);
	view.setUint16(32, 2, true);
	view.setUint16(34, 16, true);
	text(36, 'data');
	view.setUint32(40, bytes, true);

	samples.forEach((sample, index) => {
		const clamped = Math.max(-1, Math.min(1, sample));
		view.setInt16(44 + index * 2, Math.round(clamped * 32767), true);
	});

	return new Blob([view], { type: 'audio/wav' });
}
