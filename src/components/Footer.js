import React from 'react';
import { FiInstagram, FiMail } from 'react-icons/fi';
import '../styles/Footer.css';

const Footer = () => {
  return (
    <footer className="footer" id="contact">
      <div className="container">
        <div className="footer-content">
          <div className="footer-section">
            <h3>LOST-FYLES</h3>
          </div>
          <div className="footer-section">
            <h4>Quick Links</h4>
            <a href="#home">Home</a>
            <a href="#products">Shop</a>
            <a href="#insight">Insight</a>
            <a href="#contact">Contact</a>
          </div>
          <div className="footer-section">
            <h4>Contact Us</h4>
            <div className="social-links">
              <a href="https://www.instagram.com/lostfyles.tx/" target="_blank" rel="noopener noreferrer"><FiInstagram /></a>
              <a href="mailto:Lostfylestx@gmail.com"><FiMail /></a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>&copy; 2024 Lost-Fyles. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
