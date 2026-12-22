/**
 * Image storage on Workers KV instead of R2, so the server runs on the free
 * plan without an R2 subscription. Covers only the R2 calls this server makes.
 * Images expire by themselves after 24 hours, like the jobs they belong to.
 */
const TTL_SECONDS = 24 * 60 * 60;

interface StoredMetadata {
	contentType?: string;
}

export class KvImages {
	readonly #kv: KVNamespace;

	constructor(kv: KVNamespace) {
		this.#kv = kv;
	}

	async put(key: string, bytes: Uint8Array, options?: { httpMetadata?: { contentType?: string } }): Promise<void> {
		const copy = new Uint8Array(bytes);
		await this.#kv.put(key, copy.buffer, {
			expirationTtl: TTL_SECONDS,
			metadata: { contentType: options?.httpMetadata?.contentType } satisfies StoredMetadata,
		});
	}

	async get(key: string) {
		const { value, metadata } = await this.#kv.getWithMetadata<StoredMetadata>(key, "arrayBuffer");
		if (!value) return null;
		return {
			body: value,
			size: value.byteLength,
			httpMetadata: { contentType: metadata?.contentType },
			arrayBuffer: async () => value,
		};
	}

	async delete(keys: string | string[]): Promise<void> {
		for (const key of Array.isArray(keys) ? keys : [keys]) await this.#kv.delete(key);
	}
}

export function imageStore(env: { IMAGES: KVNamespace }): KvImages {
	return new KvImages(env.IMAGES);
}
