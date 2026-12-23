const nodemailer = require('nodemailer');
const AppError = require('../Logics/AppError');
const { default: axios } = require('axios');


const sendEmail=async(message)=>{
    try{
        const transporter = nodemailer.createTransport({
            host: 'smtp.gmail.com',
            // port: 587,
            port: 465,
            secure: true,
            // secure: false,
            auth: {
                user: 'vijaybeeee2020@gmail.com',
                pass: 'dkpv shen rwjl cagq'
            },
            tls: {
                rejectUnauthorized: false
            }
        });
        
        const mailOptions = {
            from: 'vijaybeeee2020@gmail.com',
            to: 'vijaybeeee2020@gmail.com',
            subject: 'Server Status',
            text: `${message}`
        };

        
        
        
        transporter.sendMail(mailOptions, (error, info) => {
            if (error) {
                console.log('Error:', error);
            } else {
                console.log('Email sent:', info.response);
            }
        });
    }catch(err){
        throw new AppError(err.message)
    }
}

let message;

async function getStatus(){
    //Aathirran travels
    const status=await axios.get('https://app.aathirrantravels.in/')
    console.log(status.status)
    if(status.status===200) {sendEmail('Server Running Successfully')}
    else if(status.status!==200) {sendEmail('Oops Server has down')}
}

// getStatus()



module.exports = sendEmail;