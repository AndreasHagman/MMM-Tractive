/* Pure helpers shared by node_helper (require) and the browser module (getScripts). */
(function (root, factory) {
	if (typeof module === "object" && module.exports) {
		module.exports = factory();
	} else {
		root.TractiveFormat = factory();
	}
})(typeof self !== "undefined" ? self : this, function () {
	function num(v) {
		return typeof v === "number" && isFinite(v) ? v : null;
	}

	function buildPetStatus({ pet, tracker, hw, pos, health }) {
		const details = (pet && pet.details) || {};
		const latlong = pos && Array.isArray(pos.latlong) ? pos.latlong : null;
		const activity = health && health.activity ? health.activity : null;
		return {
			petId: pet ? pet._id : null,
			trackerId: (tracker && tracker._id) || (pet && pet.device_id) || null,
			name: details.name || null,
			battery: num(hw && hw.battery_level),
			charging: !!(tracker && tracker.charging_state === "CHARGING"),
			powerSaving: !!(hw && hw.power_saving_zone_id != null),
			trackerState: (tracker && tracker.state) || null,
			hwTime: num(hw && hw.time),
			position: latlong
				? { lat: latlong[0], lon: latlong[1], accuracy: num(pos.pos_uncertainty), time: num(pos.time) }
				: null,
			activity: activity
				? { minutesActive: num(activity.minutesActive), minutesGoal: num(activity.minutesGoal) }
				: null
		};
	}

	function batteryState(level, charging, cfg) {
		if (charging) return "charging";
		if (level == null) return "unknown";
		if (level < cfg.lowBatteryThreshold) return "low";
		if (level < cfg.warnBatteryThreshold) return "warn";
		return "normal";
	}

	function batteryIcon(level) {
		if (level == null) return "fa-battery-empty";
		if (level >= 90) return "fa-battery-full";
		if (level >= 65) return "fa-battery-three-quarters";
		if (level >= 40) return "fa-battery-half";
		if (level >= 15) return "fa-battery-quarter";
		return "fa-battery-empty";
	}

	function isStale(updatedAt, interval, now) {
		if (updatedAt == null) return false;
		return now - updatedAt > 2 * interval;
	}

	return { buildPetStatus, batteryState, batteryIcon, isStale };
});
