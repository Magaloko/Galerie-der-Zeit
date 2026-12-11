import { permanentRedirect } from "next/navigation";

export default function AvailableEntry() {
  permanentRedirect("/katalog?available=1");
}
