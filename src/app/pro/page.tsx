import type { Metadata } from "next";
import { ProPlansPage } from "./pro-plans-page";

export const metadata: Metadata = {
  title: "NoGuess Pro Plans",
  description:
    "Compare NoGuess's 7-day trial, 30-day Pro, and 90-day Pro plan previews.",
};

export default function Page() {
  return <ProPlansPage />;
}
