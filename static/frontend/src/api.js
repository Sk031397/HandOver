import { invoke } from "@forge/bridge";

export const call = (name, payload = {}) => invoke(name,payload);