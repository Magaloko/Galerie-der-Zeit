import { permanentRedirect } from "next/navigation";

export default function AvailableEntry() {
  permanentRedirect("/tg?available=1");
}
