import React from 'react';

const TEAL = '#2BB3BB';
const ORANGE = '#F97316';
const BG = '#0B0F12';

const Section = ({ title, children }) => (
  <div className="mb-10">
    <h2 style={{ color: TEAL, fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.75rem', letterSpacing: '-0.01em' }}>{title}</h2>
    <div style={{ color: 'rgba(255,255,255,0.55)', lineHeight: 1.85, fontSize: '0.97rem' }}>{children}</div>
  </div>
);

export default function Privacy() {
  return (
    <div style={{ background: BG, minHeight: '100vh', color: 'white', fontFamily: "'Inter', -apple-system, sans-serif" }}>
      <title>SoundByte Privacy Policy</title>

      {/* Header */}
      <div style={{ borderBottom: '1px solid rgba(255,255,255,0.07)', background: 'rgba(255,255,255,0.02)' }}>
        <div className="max-w-3xl mx-auto px-6 py-5 flex items-center justify-between">
          <a href="/Landing" style={{ color: TEAL, fontWeight: 700, fontSize: '1.1rem', textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill={TEAL}>
              <path d="M11 3l-6 6 6 6-1.2 1.2L2.6 9l7.2-7.2z" />
            </svg>
            SoundByte.cloud
          </a>
          <span style={{ color: 'rgba(255,255,255,0.25)', fontSize: '0.8rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Legal</span>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-6 py-16">
        {/* Title */}
        <div className="mb-14">
          <p style={{ color: ORANGE, fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '1rem' }}>Legal</p>
          <h1 style={{ fontSize: 'clamp(2.2rem, 5vw, 3.2rem)', fontWeight: 900, letterSpacing: '-0.04em', lineHeight: 1.1, marginBottom: '1rem' }}>
            SoundByte Privacy Policy
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.9rem' }}>Last updated: February 20, 2026</p>
          <div style={{ marginTop: '1.5rem', height: 2, background: `linear-gradient(90deg, ${TEAL}, ${ORANGE}, transparent)`, opacity: 0.4, borderRadius: 2 }} />
        </div>

        <Section title="1. Introduction">
          <p>Welcome to SoundByte.cloud ("SoundByte", "we", "our", or "us"). We are committed to protecting your personal information and your right to privacy. This Privacy Policy describes how we collect, use, and share information about you when you use our website, mobile application, and related services (collectively, the "Service").</p>
          <br />
          <p>By using SoundByte, you agree to the collection and use of information in accordance with this policy.</p>
        </Section>

        <Section title="2. Information We Collect">
          <p className="mb-3"><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Information you provide directly:</strong></p>
          <ul style={{ paddingLeft: '1.25rem', marginBottom: '1rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Account registration details (name, email address)</li>
            <li style={{ marginBottom: '0.4rem' }}>Profile information (username, avatar, bio)</li>
            <li style={{ marginBottom: '0.4rem' }}>Audio content you record and publish</li>
            <li style={{ marginBottom: '0.4rem' }}>Comments, likes, and other interactions</li>
          </ul>
          <p className="mb-3"><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Information collected automatically:</strong></p>
          <ul style={{ paddingLeft: '1.25rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Usage data (pages visited, features used, playback history)</li>
            <li style={{ marginBottom: '0.4rem' }}>Device and browser information</li>
            <li style={{ marginBottom: '0.4rem' }}>IP address and approximate location</li>
            <li style={{ marginBottom: '0.4rem' }}>Cookies and similar tracking technologies</li>
          </ul>
        </Section>

        <Section title="3. How We Use Your Information">
          <p>We use the information we collect to:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Provide, operate, and improve the Service</li>
            <li style={{ marginBottom: '0.4rem' }}>Personalize your experience and content recommendations</li>
            <li style={{ marginBottom: '0.4rem' }}>Send you service-related notifications and updates</li>
            <li style={{ marginBottom: '0.4rem' }}>Analyze usage patterns to enhance our platform</li>
            <li style={{ marginBottom: '0.4rem' }}>Ensure platform safety and prevent abuse</li>
            <li style={{ marginBottom: '0.4rem' }}>Comply with legal obligations</li>
          </ul>
        </Section>

        <Section title="4. Sharing Your Information">
          <p>We do not sell your personal information. We may share information with:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Service providers</strong> who assist us in operating the Service (hosting, analytics, payments)</li>
            <li style={{ marginBottom: '0.4rem' }}><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Other users</strong> when you publish public content or interact on the platform</li>
            <li style={{ marginBottom: '0.4rem' }}><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Law enforcement</strong> when required by applicable law or to protect rights and safety</li>
            <li style={{ marginBottom: '0.4rem' }}><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Business successors</strong> in connection with a merger, acquisition, or sale of assets</li>
          </ul>
        </Section>

        <Section title="5. Data Retention">
          <p>We retain your personal information for as long as your account is active or as needed to provide the Service. You may request deletion of your account and associated data at any time by contacting us at <a href="mailto:privacy@soundbyte.cloud" style={{ color: TEAL }}>privacy@soundbyte.cloud</a>.</p>
        </Section>

        <Section title="6. Your Rights">
          <p>Depending on your location, you may have rights including:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Access to and portability of your personal data</li>
            <li style={{ marginBottom: '0.4rem' }}>Correction of inaccurate or incomplete data</li>
            <li style={{ marginBottom: '0.4rem' }}>Deletion of your personal data ("right to be forgotten")</li>
            <li style={{ marginBottom: '0.4rem' }}>Objection to or restriction of certain processing</li>
            <li style={{ marginBottom: '0.4rem' }}>Withdrawal of consent at any time</li>
          </ul>
          <br />
          <p>To exercise these rights, contact us at <a href="mailto:privacy@soundbyte.cloud" style={{ color: TEAL }}>privacy@soundbyte.cloud</a>.</p>
        </Section>

        <Section title="7. Cookies">
          <p>We use cookies and similar technologies to operate and improve the Service, remember your preferences, and analyze traffic. You can control cookies through your browser settings, though disabling certain cookies may affect functionality.</p>
        </Section>

        <Section title="8. Security">
          <p>We implement industry-standard security measures to protect your information. However, no method of transmission over the Internet or electronic storage is 100% secure. We encourage you to use a strong password and keep your account credentials confidential.</p>
        </Section>

        <Section title="9. Children's Privacy">
          <p>SoundByte is not intended for children under the age of 13. We do not knowingly collect personal information from children under 13. If you believe we have inadvertently collected such information, please contact us immediately.</p>
        </Section>

        <Section title="10. Changes to This Policy">
          <p>We may update this Privacy Policy from time to time. We will notify you of significant changes by posting a notice on the Service or sending you an email. Your continued use of SoundByte after changes take effect constitutes acceptance of the updated policy.</p>
        </Section>

        <Section title="11. Contact Us">
          <p>If you have questions about this Privacy Policy or our data practices, please contact us:</p>
          <div style={{ marginTop: '1rem', padding: '1.25rem', borderRadius: '0.75rem', background: 'rgba(43,179,187,0.05)', border: '1px solid rgba(43,179,187,0.15)' }}>
            <p style={{ color: 'rgba(255,255,255,0.7)' }}>📧 <a href="mailto:privacy@soundbyte.cloud" style={{ color: TEAL }}>privacy@soundbyte.cloud</a></p>
            <p style={{ color: 'rgba(255,255,255,0.7)', marginTop: '0.4rem' }}>🌐 SoundByte.cloud</p>
          </div>
        </Section>
      </div>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid rgba(255,255,255,0.05)', padding: '2rem 1.5rem' }}>
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '0.82rem' }}>© 2026 SoundByte.cloud</span>
          <div style={{ display: 'flex', gap: '1.5rem' }}>
            <a href="/Privacy" style={{ color: TEAL, fontSize: '0.82rem', textDecoration: 'none', fontWeight: 600 }}>Privacy</a>
            <a href="/Terms" style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.82rem', textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseEnter={e => e.target.style.color = ORANGE}
              onMouseLeave={e => e.target.style.color = 'rgba(255,255,255,0.3)'}>Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}