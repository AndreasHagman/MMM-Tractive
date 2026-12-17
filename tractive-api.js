/*
 * Minimal client for Tractive's unofficial REST API (graph.tractive.com).
 * Endpoints and client id mirror the Python library aiotractive (github.com/zhulik/aiotractive).
 * Never log credentials or tokens.
 */
const { buildPetStatus } = require("./format.js");

const API_URL = "https://graph.tractive.com/4/";
const APS_API_URL = "https://aps-api.tractive.com/api/1/";
const CLIENT_ID = "625e533dc3c3b41c28a669f0";
const REAUTH_MARGIN_SEC = 3600;
const TIMEOUT_MS = 10000;

class TractiveError extends Error {
	constructor(message, code, status) {
		super(message);
		this.name = "TractiveError";
		this.code = code; // "auth" | "http" | "rate_limit" | "network"
		this.status = status;
	}
}

class TractiveClient {
	constructor({ email, password, fetch: fetchImpl, now, clientId } = {}) {
		this.email = email;
		this.password = password;
		this.fetch = fetchImpl || globalThis.fetch;
		this.now = now || Date.now;
		this.clientId = clientId || CLIENT_ID;
		this.credentials = null;
	}

	baseHeaders() {
		return {
			"x-tractive-client": this.clientId,
			"content-type": "application/json;charset=UTF-8",
			accept: "application/json, text/plain, */*"
		};
	}

	async send(url, opts) {
		try {
			return await this.fetch(url, { ...opts, signal: AbortSignal.timeout ? AbortSignal.timeout(TIMEOUT_MS) : undefined });
		} catch (e) {
			throw new TractiveError(`Network error: ${e.message}`, "network");
		}
	}

	async authenticate() {
		if (this.credentials && this.credentials.expires_at - this.now() / 1000 >= REAUTH_MARGIN_SEC) {
			return this.credentials;
		}
		this.credentials = null;
		if (!this.email || !this.password) {
			throw new TractiveError("Missing email/password", "auth");
		}
		const res = await this.send(`${API_URL}auth/token`, {
			method: "POST",
			headers: this.baseHeaders(),
			body: JSON.stringify({ platform_email: this.email, platform_token: this.password, grant_type: "tractive" })
		});
		if (res.status === 401 || res.status === 403) {
			throw new TractiveError("Login rejected (check email/password)", "auth", res.status);
		}
		if (!res.ok) {
			throw new TractiveError(`Login failed with HTTP ${res.status}`, res.status === 429 ? "rate_limit" : "http", res.status);
		}
		const body = await res.json();
		if (!body || !body.user_id || !body.access_token) {
			throw new TractiveError("Login response missing token", "auth");
		}
		this.credentials = { user_id: body.user_id, access_token: body.access_token, expires_at: Number(body.expires_at) || 0 };
		return this.credentials;
	}

	async request(path, { base = API_URL, nullOn = [], retried = false } = {}) {
		const cred = await this.authenticate();
		const res = await this.send(`${base}${path}`, {
			method: "GET",
			headers: { ...this.baseHeaders(), "x-tractive-user": cred.user_id, authorization: `Bearer ${cred.access_token}` }
		});
		if (res.status === 401 && !retried) {
			this.credentials = null;
			return this.request(path, { base, nullOn, retried: true });
		}
		if (nullOn.includes(res.status)) return null;
		if (res.status === 401 || res.status === 403) {
			throw new TractiveError(`Unauthorized (HTTP ${res.status}) for ${path.split("/")[0]}`, "auth", res.status);
		}
		if (res.status === 429) throw new TractiveError("Rate limited by Tractive", "rate_limit", 429);
		if (!res.ok) throw new TractiveError(`HTTP ${res.status} for ${path.split("/")[0]}`, "http", res.status);
		return res.json();
	}

	async getTrackableObjects() {
		const cred = await this.authenticate();
		return (await this.request(`user/${cred.user_id}/trackable_objects`)) || [];
	}

	getTrackableObject(id) {
		return this.request(`trackable_object/${id}`);
	}

	getTracker(id) {
		return this.request(`tracker/${id}`);
	}

	async getHwReport(id) {
		return (await this.request(`device_hw_report/${id}/`, { nullOn: [404] })) || {};
	}

	async getPosReport(id) {
		return (await this.request(`device_pos_report/${id}`, { nullOn: [404] })) || {};
	}

	getHealthOverview(petId) {
		return this.request(`pet/${petId}/health/overview`, { base: APS_API_URL, nullOn: [400, 403, 404] });
	}

	/**
	 * Fetch status for all pets (or the one whose tracker matches trackerId),
	 * calling only the endpoints the requested fields need.
	 */
	async fetchStatus({ fields = ["battery"], trackerId = null } = {}) {
		const want = new Set(fields);
		const needHw = want.has("battery") || want.has("powerSaving");
		const needTracker = want.has("battery") || want.has("charging");
		const needPos = want.has("position") || want.has("lastSeen");
		const needHealth = want.has("activity");

		const objects = await this.getTrackableObjects();
		const pets = await Promise.all(objects.map((o) => this.getTrackableObject(o._id)));
		const selected = pets.filter((p) => p && p.device_id && (!trackerId || p.device_id === trackerId));

		return Promise.all(
			selected.map(async (pet) => {
				const id = pet.device_id;
				const [tracker, hw, pos, health] = await Promise.all([
					needTracker ? this.getTracker(id) : null,
					needHw ? this.getHwReport(id) : null,
					needPos ? this.getPosReport(id) : null,
					needHealth ? this.getHealthOverview(pet._id) : null
				]);
				return buildPetStatus({ pet, tracker, hw, pos, health });
			})
		);
	}
}

module.exports = { TractiveClient, TractiveError, API_URL, APS_API_URL, CLIENT_ID };
