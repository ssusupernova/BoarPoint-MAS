import type { Listing } from "./state";
import { isDapitanBarangay } from "../../constants/dapitan";

export function validateListing(d: Listing, step: string): string {
  const nonnegative = (v: string) =>
    /^\d+(\.\d{1,2})?$/.test(v) && Number(v) >= 0;
  const integer = (v: string) => /^\d+$/.test(v) && Number(v) > 0;
  const date = (v: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(v)) &&
    new Date(v).toISOString().slice(0, 10) === v;
  if (step === "add" || step === "review") {
    if (![d.name, d.roomName].every((v) => v.trim()))
      return "Complete the property name and room name.";
    if (!isDapitanBarangay(d.area))
      return "Select a valid Dapitan City barangay.";
    if (!d.address.trim())
      return "The complete property address could not be generated.";
  }
  if (step === "terms" || step === "review") {
    if (!nonnegative(d.rent) || !nonnegative(d.deposit) || !integer(d.lease))
      return "Enter non-negative rent and deposit, and a whole number of lease months.";
    if (!date(d.availableFrom) || (d.availableUntil && !date(d.availableUntil)))
      return "Enter valid dates in YYYY-MM-DD format.";
    if (d.availableUntil && d.availableFrom > d.availableUntil)
      return "The availability end date must be on or after the start date.";
  }
  if (step === "agent" || step === "review") {
    if (
      !nonnegative(d.minRent) ||
      Number(d.minRent) > Number(d.rent) ||
      !nonnegative(d.minDeposit) ||
      Number(d.minDeposit) > Number(d.deposit)
    )
      return "Private rent and deposit floors must be non-negative and no higher than the listed amounts.";
    if (
      !integer(d.minLease) ||
      !integer(d.maxLease) ||
      Number(d.minLease) > Number(d.maxLease) ||
      Number(d.lease) < Number(d.minLease) ||
      Number(d.lease) > Number(d.maxLease)
    )
      return "The preferred lease must be within the minimum and maximum lease.";
    if (
      d.moveUntil &&
      (!date(d.moveUntil) ||
        d.moveUntil < d.availableFrom ||
        (d.availableUntil && d.moveUntil > d.availableUntil))
    )
      return "The last move-in date must fall within the availability dates.";
    if (
      d.weights.some((v) => !/^\d+$/.test(v) || Number(v) > 100) ||
      d.weights.reduce((a, v) => a + Number(v), 0) !== 100
    )
      return "Priority weights must be whole percentages adding up to 100.";
  }
  return "";
}
