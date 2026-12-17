const { test } = require("node:test");
const assert = require("node:assert/strict");
const { TractiveClient, TractiveError } = require("../tractive-api.js");

function response(status, body) {
	return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function fakeFetch(routes) {
	const calls = [];
	const fn = async (url, opts = {}) => {
		calls.push({ url, opts });
		const key = `${opts.method || "GET"} ${url}`;
		const handler = routes[key];
		if (!handler) throw new Error(`unexpected request ${key}`);
		return typeof handler === "function" ? handler(calls) : handler;
	};
	fn.calls = calls;
	return fn;
}

const AUTH = "POST https://graph.tractive.com/4/auth/token";
const authOk = (exp = 2_000_000_000) => response(200, { user_id: "u1", access_token: "tok", expires_at: exp });

test("login posts credentials with client header and reuses token", async () => {
	const fetch = fakeFetch({
		[AUTH]: authOk(),
		"GET https://graph.tractive.com/4/user/u1/trackable_objects": response(200, [{ _id: "p1" }])
	});
	const c = new TractiveClient({ email: "a@b", password: "pw", fetch, now: () => 1_000_000_000_000 });
	await c.getTrackableObjects();
	await c.getTrackableObjects();
	const auths = fetch.calls.filter((x) => x.url.endsWith("auth/token"));
	assert.equal(auths.length, 1);
	const body = JSON.parse(auths[0].opts.body);
	assert.deepEqual(body, { platform_email: "a@b", platform_token: "pw", grant_type: "tractive" });
	assert.equal(auths[0].opts.headers["x-tractive-client"], "625e533dc3c3b41c28a669f0");
	const get = fetch.calls[1];
	assert.equal(get.opts.headers.authorization, "Bearer tok");
	assert.equal(get.opts.headers["x-tractive-user"], "u1");
});

test("re-authenticates when token is within an hour of expiry", async () => {
	const nowSec = 1_000_000_000;
	const fetch = fakeFetch({
		[AUTH]: authOk(nowSec + 1800),
		"GET https://graph.tractive.com/4/tracker/T": response(200, { _id: "T" })
	});
	const c = new TractiveClient({ email: "a", password: "b", fetch, now: () => nowSec * 1000 });
	await c.getTracker("T");
	await c.getTracker("T");
	assert.equal(fetch.calls.filter((x) => x.url.endsWith("auth/token")).length, 2);
});

test("retries once with fresh login on 401", async () => {
	let n = 0;
	const fetch = fakeFetch({
		[AUTH]: authOk(),
		"GET https://graph.tractive.com/4/device_hw_report/T/": () => (++n === 1 ? response(401, {}) : response(200, { battery_level: 50 }))
	});
	const c = new TractiveClient({ email: "a", password: "b", fetch, now: () => 1_000_000_000_000 });
	const hw = await c.getHwReport("T");
	assert.equal(hw.battery_level, 50);
	assert.equal(fetch.calls.filter((x) => x.url.endsWith("auth/token")).length, 2);
});

test("failed login throws TractiveError with code auth", async () => {
	const fetch = fakeFetch({ [AUTH]: response(401, {}) });
	const c = new TractiveClient({ email: "a", password: "wrong", fetch });
	await assert.rejects(c.getTrackableObjects(), (e) => e instanceof TractiveError && e.code === "auth" && !e.message.includes("wrong"));
});

test("health overview uses aps-api base and returns null on 403", async () => {
	const fetch = fakeFetch({
		[AUTH]: authOk(),
		"GET https://aps-api.tractive.com/api/1/pet/p1/health/overview": response(403, {})
	});
	const c = new TractiveClient({ email: "a", password: "b", fetch, now: () => 1_000_000_000_000 });
	assert.equal(await c.getHealthOverview("p1"), null);
});

test("fetchStatus only calls endpoints needed for fields", async () => {
	const fetch = fakeFetch({
		[AUTH]: authOk(),
		"GET https://graph.tractive.com/4/user/u1/trackable_objects": response(200, [{ _id: "p1" }]),
		"GET https://graph.tractive.com/4/trackable_object/p1": response(200, { _id: "p1", details: { name: "Bella" }, device_id: "T" }),
		"GET https://graph.tractive.com/4/tracker/T": response(200, { _id: "T", charging_state: "NOT_CHARGING" }),
		"GET https://graph.tractive.com/4/device_hw_report/T/": response(200, { battery_level: 72 })
	});
	const c = new TractiveClient({ email: "a", password: "b", fetch, now: () => 1_000_000_000_000 });
	const pets = await c.fetchStatus({ fields: ["battery"] });
	assert.equal(pets.length, 1);
	assert.equal(pets[0].name, "Bella");
	assert.equal(pets[0].battery, 72);
	assert.equal(pets[0].charging, false);
	assert.ok(!fetch.calls.some((x) => x.url.includes("pos_report") || x.url.includes("health")));
});

test("fetchStatus filters by trackerId", async () => {
	const fetch = fakeFetch({
		[AUTH]: authOk(),
		"GET https://graph.tractive.com/4/user/u1/trackable_objects": response(200, [{ _id: "p1" }, { _id: "p2" }]),
		"GET https://graph.tractive.com/4/trackable_object/p1": response(200, { _id: "p1", details: { name: "A" }, device_id: "T1" }),
		"GET https://graph.tractive.com/4/trackable_object/p2": response(200, { _id: "p2", details: { name: "B" }, device_id: "T2" }),
		"GET https://graph.tractive.com/4/tracker/T2": response(200, { _id: "T2" }),
		"GET https://graph.tractive.com/4/device_hw_report/T2/": response(200, { battery_level: 10 })
	});
	const c = new TractiveClient({ email: "a", password: "b", fetch, now: () => 1_000_000_000_000 });
	const pets = await c.fetchStatus({ fields: ["battery"], trackerId: "T2" });
	assert.deepEqual(pets.map((p) => p.name), ["B"]);
});
