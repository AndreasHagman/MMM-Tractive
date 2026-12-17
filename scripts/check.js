#!/usr/bin/env node
/*
 * Quick live check against Tractive. Reads credentials from the environment,
 * so nothing secret ends up in shell history or config:
 *   TRACTIVE_EMAIL=... TRACTIVE_PASSWORD=... node scripts/check.js
 * Prints pets, tracker ids and status. Never prints the password or token.
 */
const { TractiveClient } = require("../tractive-api.js");

const email = process.env.TRACTIVE_EMAIL;
const password = process.env.TRACTIVE_PASSWORD;
if (!email || !password) {
	console.error("Set TRACTIVE_EMAIL and TRACTIVE_PASSWORD in the environment.");
	process.exit(2);
}

const client = new TractiveClient({ email, password });
client
	.fetchStatus({ fields: ["battery", "charging", "powerSaving", "position", "lastSeen", "activity"] })
	.then((pets) => {
		if (!pets.length) console.log("No pets with trackers found on this account.");
		for (const p of pets) console.log(JSON.stringify(p, null, 2));
	})
	.catch((e) => {
		console.error(`Failed (${e.code || "unknown"}): ${e.message}`);
		process.exit(1);
	});
