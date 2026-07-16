import { NextResponse } from "next/server";
import { Session } from "../../../lib/session.js";
export async function GET() { return NextResponse.json({ items: Session.all() }); }
