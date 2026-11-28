// The release artifact must never inherit development defaults, even outside a PaaS.
process.env.NODE_ENV = "production";
await import("./server");
export {};
