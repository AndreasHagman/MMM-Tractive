/* global Module, TractiveFormat, moment */
Module.register("MMM-Tractive", {
	defaults: {
		email: "",
		password: "",
		trackerId: null, // null = all pets on the account
		fields: ["battery"], // battery, charging, powerSaving, lastSeen, position, petName, activity
		lowBatteryThreshold: 20,
		warnBatteryThreshold: 40,
		updateInterval: 15 * 60 * 1000,
		showIcon: true
	},

	getScripts() {
		return [this.file("format.js")];
	},

	getStyles() {
		return ["font-awesome.css", this.file("MMM-Tractive.css")];
	},

	getTranslations() {
		return { en: "translations/en.json", nb: "translations/nb.json" };
	},

	start() {
		this.pets = null;
		this.updatedAt = null;
		this.error = null;
		this.sendSocketNotification("TRACTIVE_CONFIG", { id: this.identifier, config: this.config });
		// Re-render periodically so "stale" / "last seen" text stays current.
		setInterval(() => this.updateDom(), 60 * 1000);
	},

	socketNotificationReceived(notification, payload) {
		if (!payload || payload.id !== this.identifier) return;
		if (notification === "TRACTIVE_DATA") {
			this.pets = payload.pets;
			this.updatedAt = payload.updatedAt;
			this.error = null;
			this.updateDom(500);
		} else if (notification === "TRACTIVE_ERROR") {
			this.error = payload;
			this.updateDom(500);
		}
	},

	el(tag, className, text) {
		const e = document.createElement(tag);
		if (className) e.className = className;
		if (text != null) e.textContent = text;
		return e;
	},

	icon(name, extra) {
		return this.el("i", `fa-solid ${name}${extra ? ` ${extra}` : ""}`);
	},

	getDom() {
		const wrapper = this.el("div", "mmm-tractive");
		const fields = new Set(this.config.fields);

		if (!this.pets) {
			wrapper.appendChild(
				this.el("div", "dimmed small", this.error ? this.errorText(this.error) : this.translate("LOADING"))
			);
			return wrapper;
		}

		for (const pet of this.pets) wrapper.appendChild(this.renderPet(pet, fields));

		const stale = TractiveFormat.isStale(this.updatedAt, this.config.updateInterval, Date.now());
		if (stale || this.error) {
			const parts = [this.translate("UPDATED", { time: moment(this.updatedAt).format("HH:mm") })];
			if (this.error) parts.push(this.errorText(this.error));
			wrapper.appendChild(this.el("div", "tractive-stale xsmall dimmed", parts.join(" · ")));
		}
		return wrapper;
	},

	renderPet(pet, fields) {
		const row = this.el("div", "tractive-pet");

		if (this.config.showIcon) row.appendChild(this.icon("fa-dog", "tractive-pet-icon"));
		if (fields.has("petName") && pet.name) row.appendChild(this.el("span", "tractive-name", pet.name));

		if (fields.has("battery")) {
			const state = TractiveFormat.batteryState(pet.battery, pet.charging, this.config);
			const b = this.el("span", `tractive-battery tractive-${state}`);
			b.appendChild(pet.charging ? this.icon("fa-bolt") : this.icon(TractiveFormat.batteryIcon(pet.battery)));
			b.appendChild(this.el("span", "tractive-pct", pet.battery == null ? "–" : `${pet.battery} %`));
			row.appendChild(b);
		} else if (fields.has("charging") && pet.charging) {
			row.appendChild(this.el("span", "tractive-charging", this.translate("CHARGING")));
		}

		if (fields.has("powerSaving") && pet.powerSaving) {
			const ps = this.el("span", "tractive-powersaving dimmed");
			ps.appendChild(this.icon("fa-leaf"));
			ps.title = this.translate("POWER_SAVING");
			row.appendChild(ps);
		}

		const details = [];
		if (fields.has("lastSeen") && pet.position && pet.position.time) {
			details.push(this.translate("LAST_SEEN", { time: moment.unix(pet.position.time).fromNow() }));
		}
		if (fields.has("position") && pet.position) {
			details.push(`${pet.position.lat.toFixed(4)}, ${pet.position.lon.toFixed(4)}`);
		}
		if (fields.has("activity") && pet.activity && pet.activity.minutesActive != null) {
			details.push(
				this.translate("ACTIVITY", { active: pet.activity.minutesActive, goal: pet.activity.minutesGoal ?? "?" })
			);
		}

		if (!details.length) return row;
		const block = this.el("div", "tractive-pet-block");
		block.appendChild(row);
		block.appendChild(this.el("div", "tractive-details xsmall dimmed", details.join(" · ")));
		return block;
	},

	errorText(err) {
		if (err.code === "auth") return this.translate("ERROR_AUTH");
		if (err.code === "rate_limit") return this.translate("ERROR_RATE_LIMIT");
		return this.translate("ERROR_GENERIC");
	}
});
