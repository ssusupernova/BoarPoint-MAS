import type { Listing } from "./state";

export function validateListing(d: Listing, step: string): string {
  const positive = (v: string) => /^\d+(\.\d{1,2})?$/.test(v) && Number(v) > 0;
  const integer = (v: string) => /^\d+$/.test(v) && Number(v) > 0;
  const date = (v: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  if (step === "add" || step === "review") {
    if (![d.name, d.area, d.address, d.description].every((v) => v.trim()))
      return "Complete the listing name, area, address and description.";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.quiet))
      return "Use a 24-hour time for quiet hours, such as 22:00.";
  }
  if (step === "terms" || step === "review") {
    if (!positive(d.rent) || !positive(d.deposit) || !integer(d.lease))
      return "Enter positive rent, deposit and a whole number of lease months.";
    if (![d.moveIn, d.availableFrom, d.availableUntil].every(date))
      return "Enter valid dates in YYYY-MM-DD format.";
    if (
      d.availableFrom > d.availableUntil ||
      d.moveIn < d.availableFrom ||
      d.moveIn > d.availableUntil
    )
      return "Move-in must fall within the availability dates.";
  }
  if (step === "agent" || step === "review") {
    if (
      !positive(d.minRent) ||
      Number(d.minRent) > Number(d.rent) ||
      !positive(d.minDeposit) ||
      Number(d.minDeposit) > Number(d.deposit)
    )
      return "Private rent and deposit floors must be positive and no higher than the listed amounts.";
    if (
      !integer(d.minLease) ||
      !integer(d.maxLease) ||
      Number(d.minLease) > Number(d.maxLease) ||
      Number(d.lease) < Number(d.minLease) ||
      Number(d.lease) > Number(d.maxLease)
    )
      return "The preferred lease must be within the minimum and maximum lease.";
    if (
      !date(d.moveUntil) ||
      d.moveUntil < d.moveIn ||
      d.moveUntil > d.availableUntil
    )
      return "Move-in window must end on or after preferred move-in, within availability.";
    if (
      d.weights.some((v) => !/^\d+$/.test(v) || Number(v) > 100) ||
      d.weights.reduce((a, v) => a + Number(v), 0) !== 100
    )
      return "Priority weights must be whole percentages adding up to 100.";
  }
  return "";
}
