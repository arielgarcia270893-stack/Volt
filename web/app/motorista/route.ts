import { renderVoltPage } from "../../lib/volt-shell";
export const dynamic = "force-dynamic";
export async function GET(request:Request){return renderVoltPage(request,true)}
