import { OfficeApp } from '@/components/office/office-app'
import { SquadsHome } from '@/components/office/squads-home'

export default async function Page({ searchParams }: { searchParams: Promise<{ squad?: string }> }) {
  const { squad } = await searchParams
  return squad ? <OfficeApp /> : <SquadsHome />
}
