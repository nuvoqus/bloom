import { can, refuse, yes } from '../../../server/guard.ts'
export const dynamic = 'force-dynamic'
/** Says which extras are set up. It never says anything about the keys themselves. */
export async function GET(req: Request) { return (await refuse(req)) ?? yes(can()) }
