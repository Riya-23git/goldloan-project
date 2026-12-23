import Api from '../api/api'
import React, { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";

const TenantPage = () => {
  const navigate = useNavigate();
  const { tenantDomain } = useParams();
  const [tenant_name, tenant_domain] = tenantDomain.split(".");

  const isTenantExists = async (tenant_name, tenant_domain) => {
    console.log(tenant_name, tenant_domain);

    try {
      const tenant = await Api.get(
        `/tenant/getTenantByTenantNameAndTenantDomain/.${tenant_domain}`,
        {
          headers: {
            "x-client-id": sessionStorage.getItem("client_id"),
          },
        },
        { withCredentials: true }
      );
      console.log(tenant.data.data);
      const tenant_id = tenant.data.data[0].tenant_id;
      sessionStorage.setItem("tenant_id", tenant_id);

      //BranchId
      if (sessionStorage.getItem("branch")) {
        const branch = await Api.get(
          `${
            import.meta.env.VITE_BACKEND_URL
          }/branch/getBranchByTenantIdAndBranchName/${tenant_id}/${sessionStorage.getItem(
            "branch"
          )}`,
          {
            headers: {
              "x-client-id": sessionStorage.getItem("client_id"),
            },
          },
          { withCredentials: true }
        );
        console.log(branch.data.data);
        const branch_id = branch.data.data[0].branch_id;
        sessionStorage.setItem("branch_id", branch_id);
      }

      // Login
      const full_name = sessionStorage.getItem("username");
      try {
        const response = await Api.get(
          `/user/getUserByTenantIdAndUserName/${tenant_id}/${full_name}`,
          {
            headers: {
              "x-client-id": sessionStorage.getItem("client_id"),
            },
          },
          { withCredentials: true }
        );
        console.log(response);
        if (response.status === 200) {
          console.log(response.data);
          sessionStorage.setItem("user_id", response.data.data[0].user_id);
          window.SuccessMSG("Login Successfully");
          navigate(`/`);
        }
      } catch (err) {
        window.FailedMSG(err.message);
      }
    } catch (err) {
      console.log(err.message);
      navigate(
        `/${sessionStorage.getItem(
          "tenant_domain"
        )}`
      );
    }
  };

  useEffect(() => {
    console.log("TenatnPage");
    // // Clear session and local storage when the component mounts
    // sessionStorage.clear();
    // localStorage.clear();

    // Call the function directly
    isTenantExists(tenant_name, tenant_domain);
  }, [tenant_name, tenant_domain, navigate]);

  return <div></div>;
};

export default TenantPage;
