const NodeHelper = require("node_helper");
const Log = require("logger");
const { TractiveClient } = require("./tractive-api.js");

const MIN_INTERVAL = 5 * 60 * 1000;

module.exports = NodeHelper.create({
	start() {
		Log.log(`${this.name}: starting node helper`);
		this.instances = {};
	},

	socketNotificationReceived(notification, payload) {
		if (notification !== "TRACTIVE_CONFIG" || !payload || !payload.id) return;
		const { id, config } = payload;
		const existing = this.instances[id];
		if (existing) {
			// Browser reload: resend what we have instead of starting a second poller.
			this.resend(id);
			return;
		}
		const interval = Math.max(Number(config.updateInterval) || 0, MIN_INTERVAL);
		const inst = {
			config,
			interval,
			client: new TractiveClient({ email: config.email, password: config.password }),
			last: null,
			lastError: null,
			timer: null
		};
		this.instances[id] = inst;
		Log.log(`${this.name}: instance ${id} polling every ${Math.round(interval / 60000)} min`);
		this.poll(id);
		inst.timer = setInterval(() => this.poll(id), interval);
	},

	resend(id) {
		const inst = this.instances[id];
		if (inst.last) this.sendSocketNotification("TRACTIVE_DATA", { id, ...inst.last });
		if (inst.lastError) this.sendSocketNotification("TRACTIVE_ERROR", { id, ...inst.lastError });
	},

	async poll(id) {
		const inst = this.instances[id];
		try {
			const pets = await inst.client.fetchStatus({ fields: inst.config.fields, trackerId: inst.config.trackerId });
			inst.last = { pets, updatedAt: Date.now() };
			inst.lastError = null;
			this.sendSocketNotification("TRACTIVE_DATA", { id, ...inst.last });
		} catch (e) {
			const code = e.code || "unknown";
			inst.lastError = { code, message: e.message, at: Date.now() };
			Log.error(`${this.name}: ${code}: ${e.message}`);
			this.sendSocketNotification("TRACTIVE_ERROR", { id, ...inst.lastError });
		}
	},

	stop() {
		for (const inst of Object.values(this.instances)) clearInterval(inst.timer);
	}
});
