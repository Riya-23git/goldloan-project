import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import Api from '../api/api';

import { log } from "../utils/logger";
const UserActivityTracking = ({ userId }) => {
    const [loginTime, setLoginTime] = useState(new Date());
    const [sessionDuration, setSessionDuration] = useState(0);
    const isLoginTracked = useRef(false);  // Track login API call
    const isLogoutTracked = useRef(false); // Track logout API call

    useEffect(() => {
        log.debug("User Activity Tracking Initialized");

        const getBrowserInfo = () => {
            const ua = navigator.userAgent;
            if (ua.includes('Chrome') && !ua.includes('Edg')) return 'Chrome';
            if (ua.includes('Firefox')) return 'Firefox';
            if (ua.includes('Safari') && !ua.includes('Chrome')) return 'Safari';
            if (ua.includes('Edg')) return 'Edge';
            return 'Unknown';
          };

        const getUserInfo = async () => {
            if (isLoginTracked.current) return;  // Prevent double API call
            isLoginTracked.current = true;  // Mark login as tracked

            try {
                const response = await Api.get('https://geolocation-db.com/json/');
                const ip = response?.data?.IPv4 || '0.0.0.0';
                const browser = getBrowserInfo();
                const device = navigator.platform;
                const language = navigator.language;
                const location = response ? `${response.data.city}, ${response.data.country_name}` : "Unknown";
                const browserName = navigator.userAgentData?.brands?.[0]?.brand || 'Unknown';
                const browserVersion = navigator.userAgentData?.brands?.[0]?.version || 'Unknown';

                const loginData = {
                    user_id: userId,
                    ip_address: ip.toString(),
                    browser: `${browserName} ${browserVersion}`,
                    device,
                    login_time: new Date().toISOString().slice(0, 19).replace('T', ' '),
                    language,
                    location
                };
                
                await Api.post('/user/sessionActivityLogin', loginData);

                const currentTime = new Date();
                setLoginTime(currentTime);
                sessionStorage.setItem('loginTime', currentTime.toISOString());

            } catch (error) {
                console.error("Error capturing user activity:", error.message);
            }
        };

        const storedLoginTime = sessionStorage.getItem('loginTime');
        if (storedLoginTime) {
            const parsedLoginTime = new Date(storedLoginTime);
            setLoginTime(parsedLoginTime);
            const currentTime = new Date();
            const duration = Math.floor((currentTime - parsedLoginTime) / 1000);
            setSessionDuration(duration);
        } else {
            getUserInfo();
        }

        const handleSessionEnd = async () => {
            if (isLogoutTracked.current) return; // Prevent double API call
            isLogoutTracked.current = true; // Mark logout as tracked

            try {
                const logoutTime = new Date();
                const duration = Math.floor((logoutTime - new Date(sessionStorage.getItem('loginTime'))) / 1000);

                setSessionDuration(duration);

                const logoutData = {
                    user_id: userId,
                    logout_time: logoutTime.toISOString().slice(0, 19).replace('T', ' '),
                    duration: duration.toString()
                };

                await Api.post('/user/sessionActivityLogout', logoutData);
                sessionStorage.removeItem('loginTime');
            } catch (error) {
                console.error("Error during session end:", error.message);
            }
        };

        window.addEventListener('beforeunload', handleSessionEnd);

        return () => {
            handleSessionEnd();
            window.removeEventListener('beforeunload', handleSessionEnd);
        };
    }, [userId]);
    return null; // No UI component
};

export default UserActivityTracking;
