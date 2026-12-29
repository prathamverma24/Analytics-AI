import { create } from "zustand";
export const pages = [
  "Overview",
  "AI Analyst",
  "Datasets",
  "Data Cleaning",
  "Dashboards",
  "Predictive Analytics",
  "Anomaly Detection",
  "Reports",
  "History",
  "Settings",
];
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
function current() {
  return pages.find((s) => slug(s) === location.hash.slice(2)) || "Overview";
}
export const useNavigation = create<{
  page: string;
  select: (page: string) => void;
}>((set) => ({
  page: current(),
  select: (page) => {
    location.hash = "/" + slug(page);
    set({ page });
  },
}));
window.addEventListener("hashchange", () =>
  useNavigation.setState({ page: current() }),
);
