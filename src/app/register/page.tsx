import { redirect } from "next/navigation";

// Registration is part of the single login flow now.
export default function RegisterPage() {
  redirect("/login");
}
