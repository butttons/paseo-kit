import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

export const DevServer = z.object({
	port: z.number(),
	address: z.string(), // bind address, e.g. 127.0.0.1 or 0.0.0.0
	process: z.string(), // process name, e.g. "node"
	pid: z.number(),
	command: z.string().optional(), // full command line when available
	project: z.string(), // paseo project display name or cleaned cwd
	cwd: z.string(),
});
export type DevServer = z.output<typeof DevServer>;

export const devServers = defineRpc({
	name: "devservers.list",
	input: z.object({}),
	output: z.object({
		platform: z.string(),
		servers: z.array(DevServer),
	}),
});

export const killServer = defineRpc({
	name: "devservers.kill",
	input: z.object({ pid: z.number().int().positive(), port: z.number().int().positive() }),
	output: z.object({ killed: z.boolean(), detail: z.string() }),
});
