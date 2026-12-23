import React, { useEffect, useState } from 'react'
import '../Styles/CustomerBorrow.css'
import Loans from '../json/LoanDetails.json'
import { Link } from 'react-router-dom'
import axios from 'axios'

const CustomerBorrow = () => {
  const [data,setData]=useState([])
  const [tenantId,setTenantId]=useState(sessionStorage.getItem('tenant_id'))
  const [tenantDomain,setTenantDomain]=useState(sessionStorage.getItem('tenant_domain'))

    const getAllData=async()=>{
      const resp=await Api.get(`/dashboard/getTopBorrowers/${tenantId}/10`,{
        headers: {
          Authorization: `Bearer ${sessionStorage.getItem("access_token")}`,
          'x-client-id':sessionStorage.getItem("client_id")
        },
      },
      { withCredentials: true }).then(res=>res.data)
      console.log(resp.data);
      
      setData(resp.data)
    }

    useEffect(()=>{
      getAllData()
    },[])
      
  return (
    <div className=''>
      <h6 className='borrowHeading text-lg-start text-center'>Top Borrowed Customer</h6>
    <div className='borrowBorder mt-3 col-12 col-sm-0'>
      <table className='table table-hover'>
        <thead>
        <tr>
            <th className='tableHeading text-lg-start text-center'>Customer</th>
            <th className='tableHeading text-lg-start text-center'>Loan</th>
        </tr>
        </thead>
        <tbody>
        {data.length>0 && data.map((d,index)=>{
            
           return <tr className='upComingEmiTable' key={index}>
                <td className='tableData text-lg-start text-center py-2 px-2'><Link to="/" className='text-decoration-none text-warning'>{d.first_name}</Link> </td>
                <td className='tableData text-lg-start text-center'><Link to={`/${tenantDomain}/customerDetails`} className='text-decoration-none tableData'>{d.total_loan}</Link></td> 
            </tr>
            
        })}
        </tbody> 
      </table>
    </div>
    </div>
  )
}

export default CustomerBorrow
