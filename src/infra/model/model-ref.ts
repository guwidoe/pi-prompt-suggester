import type { Model } from "@earendil-works/pi-ai";

/** Explicit references must match their provider; bare IDs must be unique. */
export function findConfiguredModel(
	models: Model<any>[],
	ref: string,
): { ok: true; model: Model<any> } | { ok: false; reason: string } {
	const separator = ref.indexOf("/");
	if (separator !== -1) {
		const provider = ref.slice(0, separator);
		const id = ref.slice(separator + 1);
		const match = models.find((model) => model.provider === provider && model.id === id);
		return match ? { ok: true, model: match } : { ok: false, reason: `Model not found: ${ref}` };
	}

	const matches = models.filter((model) => model.id === ref);
	if (matches.length === 0) return { ok: false, reason: `No model with id '${ref}' found` };
	if (matches.length > 1) {
		return {
			ok: false,
			reason: `Model id '${ref}' is ambiguous. Use provider/id. Matches: ${matches
				.slice(0, 6)
				.map((model) => `${model.provider}/${model.id}`)
				.join(", ")}`,
		};
	}
	return { ok: true, model: matches[0] };
}
