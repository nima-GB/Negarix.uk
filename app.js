'use strict';

(function () {
    const bootTimestamp = performance.now();
    const yrEl = document.getElementById('footerYear');
    if (yrEl) yrEl.textContent = String(new Date().getUTCFullYear());

    const form       = document.getElementById('contactForm');
    const inpName    = document.getElementById('inp-name');
    const inpEmail   = document.getElementById('inp-email');
    const inpMessage = document.getElementById('inp-message');
    const inpGotcha  = document.getElementById('inp-gotcha');
    const submitBtn  = document.getElementById('submitBtn');
    const msgEl      = document.getElementById('formMsg');
    const counterEl  = document.getElementById('charCounter');
    const MAX_CHARS  = 2000;

    const emailRx = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;
    let cooldownUntil = 0;

    inpMessage.addEventListener('input', () => {
        counterEl.textContent = inpMessage.value.length + ' / ' + MAX_CHARS;
    });

    function sanitiseText(str) {
        return str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
    }

    function setStatus(text, type) {
        msgEl.textContent = text;
        msgEl.className = 'form-msg' + (type ? ' ' + type : '');
    }

    function completeSubmission() {
        setStatus('Thank you. Your enquiry has been received.', 'success');
        form.reset();
        counterEl.textContent = '0 / ' + MAX_CHARS;
        if (typeof grecaptcha !== 'undefined' && typeof grecaptcha.reset === 'function') {
            grecaptcha.reset();
        }
    }

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        setStatus('', '');

        const now = performance.now();
        if (now < cooldownUntil) {
            const waitSec = Math.ceil((cooldownUntil - now) / 1000);
            setStatus('Please wait ' + waitSec + ' seconds before submitting another enquiry.', 'error');
            return;
        }

        const name     = sanitiseText(inpName.value);
        const email    = sanitiseText(inpEmail.value);
        const message  = sanitiseText(inpMessage.value);
        const honeypot = inpGotcha.value;

        if (honeypot.length > 0 || (now - bootTimestamp) < 2500) {
            completeSubmission();
            return;
        }

        if (name.length < 2 || name.length > 100) {
            setStatus('Please enter your name or organisation (2 to 100 characters).', 'error');
            inpName.focus();
            return;
        }
        if (email.length > 200 || !emailRx.test(email)) {
            setStatus('Please enter a valid email address.', 'error');
            inpEmail.focus();
            return;
        }
        if (message.length < 10) {
            setStatus('Please provide at least 10 characters in your message.', 'error');
            inpMessage.focus();
            return;
        }
        if (message.length > MAX_CHARS) {
            setStatus('Message exceeds the 2,000 character limit.', 'error');
            inpMessage.focus();
            return;
        }

        if (typeof grecaptcha === 'undefined' || typeof grecaptcha.getResponse !== 'function') {
            setStatus('Security verification failed to load. Please check your connection.', 'error');
            return;
        }
        const captchaToken = grecaptcha.getResponse();
        if (!captchaToken || captchaToken.length === 0) {
            setStatus('Please complete the security verification tickbox.', 'error');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Sending...';
        setStatus('Sending your enquiry...', 'info');

        const payload = new FormData();
        payload.append('name', name);
        payload.append('email', email);
        payload.append('message', message);
        payload.append('g-recaptcha-response', captchaToken);

        const controller = new AbortController();
        const timeoutId  = setTimeout(() => controller.abort(), 10000);

        try {
            const res = await fetch(form.action, {
                method: 'POST',
                body: payload,
                headers: { 'Accept': 'application/json' },
                signal: controller.signal,
                referrerPolicy: 'strict-origin-when-cross-origin'
            });

            if (res.ok) {
                cooldownUntil = performance.now() + 30000;
                completeSubmission();
            } else {
                setStatus('Unable to send enquiry (error ' + res.status + '). Please try again shortly.', 'error');
            }
        } catch (err) {
            if (err && err.name === 'AbortError') {
                setStatus('Request timed out. Please check your connection and retry.', 'error');
            } else {
                setStatus('Network error. Please check your connection and retry.', 'error');
            }
        } finally {
            clearTimeout(timeoutId);
            submitBtn.disabled = false;
            submitBtn.textContent = 'Send Enquiry';
        }
    });
})();