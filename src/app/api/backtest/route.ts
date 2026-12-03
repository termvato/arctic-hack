// GET: the backtest of the world model on 19 real launches. Serves data/backtest.json (live run of scripts/backtest.mts)
// or, when that file is missing, the offline mock fixture (mode "mock").
import fs from "node:fs";
import path from "node:path";
import { NextResponse, connection } from "next/server";
import fixture from "@/backtest/fixture.json";

export async function GET() {
  await connection();
  const file = path.join(process.cwd(), "data", "backtest.json");
  if (fs.existsSync(file)) return NextResponse.json(JSON.parse(fs.readFileSync(file, "utf8")));
  return NextResponse.json(fixture);
}
