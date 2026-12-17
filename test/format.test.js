const { test } = require("node:test");
const assert = require("node:assert/strict");
const fmt = require("../format.js");

test("batteryState: normal/warn/low by thresholds", () => {
	const cfg = { lowBatteryThreshold: 20, warnBatteryThreshold: 40 };
	assert.equal(fmt.batteryState(72, false, cfg), "normal");
	assert.equal(fmt.batteryState(40, false, cfg), "normal");
	assert.equal(fmt.batteryState(39, false, cfg), "warn");
	assert.equal(fmt.batteryState(19, false, cfg), "low");
	assert.equal(fmt.batteryState(15, true, cfg), "charging");
	assert.equal(fmt.batteryState(null, false, cfg), "unknown");
});

test("batteryIcon maps level to font-awesome battery glyph", () => {
	assert.equal(fmt.batteryIcon(100), "fa-battery-full");
	assert.equal(fmt.batteryIcon(80), "fa-battery-three-quarters");
	assert.equal(fmt.batteryIcon(55), "fa-battery-half");
	assert.equal(fmt.batteryIcon(30), "fa-battery-quarter");
	assert.equal(fmt.batteryIcon(5), "fa-battery-empty");
	assert.equal(fmt.batteryIcon(null), "fa-battery-empty");
});

test("buildPetStatus merges raw Tractive responses", () => {
	const s = fmt.buildPetStatus({
		pet: { _id: "p1", details: { name: "Bella" }, device_id: "TRK1" },
		tracker: { _id: "TRK1", charging_state: "CHARGING", state: "OPERATIONAL" },
		hw: { battery_level: 48, power_saving_zone_id: "z1", time: 1765880000 },
		pos: { latlong: [59.9, 10.7], pos_uncertainty: 12, time: 1765879000 },
		health: { activity: { minutesActive: 30, minutesGoal: 60 } }
	});
	assert.deepEqual(s, {
		petId: "p1",
		trackerId: "TRK1",
		name: "Bella",
		battery: 48,
		charging: true,
		powerSaving: true,
		trackerState: "OPERATIONAL",
		hwTime: 1765880000,
		position: { lat: 59.9, lon: 10.7, accuracy: 12, time: 1765879000 },
		activity: { minutesActive: 30, minutesGoal: 60 }
	});
});

test("buildPetStatus tolerates missing parts", () => {
	const s = fmt.buildPetStatus({ pet: { _id: "p1", details: {}, device_id: "T" } });
	assert.equal(s.name, null);
	assert.equal(s.battery, null);
	assert.equal(s.charging, false);
	assert.equal(s.powerSaving, false);
	assert.equal(s.position, null);
	assert.equal(s.activity, null);
});

test("isStale when older than 2x interval", () => {
	const interval = 15 * 60 * 1000;
	const now = 10_000_000_000;
	assert.equal(fmt.isStale(now - interval, interval, now), false);
	assert.equal(fmt.isStale(now - 2 * interval - 1, interval, now), true);
	assert.equal(fmt.isStale(null, interval, now), false);
});
