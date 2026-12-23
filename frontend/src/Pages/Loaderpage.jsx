// pages/LoaderPage.js
import { useEffect } from "react";
import { fetchTenantDetails } from "../services/tenantService";

export default function LoaderPage() {
  useEffect(() => {
    const init = async () => {
      const tenant = await fetchTenantDetails();

      if (tenant?.role === "ADMIN") {
        window.location.href = "/admin/dashboard";
      } else {
        window.location.href = "/user/home";
      }
    };

    init();
  }, []);

  return <h2>Loading tenant details...</h2>;
}
