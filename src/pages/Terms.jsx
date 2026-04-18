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

export default function Terms() {
  return (
    <div style={{ background: BG, minHeight: '100vh', color: 'white', fontFamily: "'Inter', -apple-system, sans-serif" }}>
      <title>SoundByte Terms of Service</title>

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
            SoundByte Terms of Service
          </h1>
          <p style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.9rem' }}>Last updated: February 20, 2026</p>
          <div style={{ marginTop: '1.5rem', height: 2, background: `linear-gradient(90deg, ${ORANGE}, ${TEAL}, transparent)`, opacity: 0.4, borderRadius: 2 }} />
        </div>

        <Section title="1. Acceptance of Terms">
          <p>By accessing or using SoundByte.cloud (the "Service"), you agree to be bound by these Terms of Service ("Terms"). If you do not agree to these Terms, please do not use the Service.</p>
          <br />
          <p>These Terms apply to all users, including visitors, registered users, and content creators. We reserve the right to update these Terms at any time; your continued use of the Service constitutes acceptance of any changes.</p>
        </Section>

        <Section title="2. Eligibility">
          <p>You must be at least 13 years of age to use SoundByte. By using the Service, you represent and warrant that you meet this age requirement and have the legal capacity to enter into these Terms.</p>
        </Section>

        <Section title="3. User Accounts">
          <p>To access certain features, you may need to create an account. You agree to:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Provide accurate and complete registration information</li>
            <li style={{ marginBottom: '0.4rem' }}>Maintain the security and confidentiality of your credentials</li>
            <li style={{ marginBottom: '0.4rem' }}>Notify us immediately of any unauthorized use of your account</li>
            <li style={{ marginBottom: '0.4rem' }}>Accept responsibility for all activity that occurs under your account</li>
          </ul>
          <br />
          <p>We reserve the right to terminate accounts that violate these Terms or our Community Guidelines.</p>
        </Section>

        <Section title="4. Content and Intellectual Property">
          <p className="mb-3"><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Your Content:</strong> You retain ownership of audio, text, and other content you create and publish on SoundByte ("User Content"). By posting User Content, you grant SoundByte a non-exclusive, worldwide, royalty-free license to use, reproduce, distribute, and display your content in connection with the Service.</p>
          <p className="mb-3"><strong style={{ color: 'rgba(255,255,255,0.8)' }}>Our Content:</strong> All platform elements, logos, designs, and software are the exclusive property of SoundByte and are protected by intellectual property laws. You may not copy, modify, or distribute our content without prior written consent.</p>
          <p><strong style={{ color: 'rgba(255,255,255,0.8)' }}>DMCA:</strong> We respect intellectual property rights. If you believe content on SoundByte infringes your copyright, please contact us at <a href="mailto:legal@soundbyte.cloud" style={{ color: TEAL }}>legal@soundbyte.cloud</a>.</p>
        </Section>

        <Section title="5. Prohibited Conduct">
          <p>You agree not to:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>Upload content that is illegal, harmful, threatening, abusive, or defamatory</li>
            <li style={{ marginBottom: '0.4rem' }}>Infringe on the intellectual property rights of others</li>
            <li style={{ marginBottom: '0.4rem' }}>Impersonate any person or entity</li>
            <li style={{ marginBottom: '0.4rem' }}>Use the Service to send spam or unsolicited communications</li>
            <li style={{ marginBottom: '0.4rem' }}>Attempt to gain unauthorized access to any part of the Service</li>
            <li style={{ marginBottom: '0.4rem' }}>Interfere with or disrupt the integrity or performance of the Service</li>
            <li style={{ marginBottom: '0.4rem' }}>Use automated tools to scrape or extract data from the Service</li>
          </ul>
        </Section>

        <Section title="6. AI-Generated Content">
          <p>SoundByte offers AI-assisted content creation tools. When using these features:</p>
          <ul style={{ paddingLeft: '1.25rem', marginTop: '0.75rem' }}>
            <li style={{ marginBottom: '0.4rem' }}>You are responsible for reviewing AI-generated content before publishing</li>
            <li style={{ marginBottom: '0.4rem' }}>AI outputs may contain inaccuracies — do not rely solely on AI for factual reporting</li>
            <li style={{ marginBottom: '0.4rem' }}>You must comply with all applicable laws regarding AI-generated content disclosure</li>
          </ul>
        </Section>

        <Section title="7. Third-Party Services">
          <p>The Service may contain links to or integrate with third-party websites and services. We are not responsible for the content, privacy practices, or terms of those third parties. Your use of third-party services is at your own risk.</p>
        </Section>

        <Section title="8. Disclaimers">
          <p>THE SERVICE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTIES OF ANY KIND, EITHER EXPRESS OR IMPLIED. SOUNDBYTE DOES NOT WARRANT THAT THE SERVICE WILL BE UNINTERRUPTED, ERROR-FREE, OR FREE OF VIRUSES OR OTHER HARMFUL COMPONENTS.</p>
        </Section>

        <Section title="9. Limitation of Liability">
          <p>TO THE MAXIMUM EXTENT PERMITTED BY LAW, SOUNDBYTE SHALL NOT BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, OR PUNITIVE DAMAGES ARISING FROM YOUR USE OF, OR INABILITY TO USE, THE SERVICE — EVEN IF WE HAVE BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.</p>
        </Section>

        <Section title="10. Indemnification">
          <p>You agree to indemnify, defend, and hold harmless SoundByte and its officers, directors, employees, and agents from any claims, damages, losses, and expenses (including legal fees) arising from your use of the Service, your User Content, or your violation of these Terms.</p>
        </Section>

        <Section title="11. Termination">
          <p>We may suspend or terminate your access to the Service at any time, with or without cause, and with or without notice. Upon termination, your right to use the Service will immediately cease. Provisions of these Terms that by their nature should survive termination shall survive.</p>
        </Section>

        <Section title="12. Governing Law">
          <p>These Terms shall be governed by and construed in accordance with the laws of the United States, without regard to its conflict of law provisions. Any disputes arising under these Terms shall be resolved exclusively in the courts located in the United States.</p>
        </Section>

        <Section title="13. Changes to Terms">
          <p>We reserve the right to modify these Terms at any time. We will notify you of material changes by posting an updated version on this page with a revised "Last updated" date. Your continued use of the Service after any changes constitutes your acceptance of the new Terms.</p>
        </Section>

        <Section title="14. Contact Us">
          <p>If you have questions about these Terms of Service, please contact us:</p>
          <div style={{ marginTop: '1rem', padding: '1.25rem', borderRadius: '0.75rem', background: 'rgba(249,115,22,0.05)', border: '1px solid rgba(249,115,22,0.15)' }}>
            <p style={{ color: 'rgba(255,255,255,0.7)' }}>📧 <a href="mailto:legal@soundbyte.cloud" style={{ color: ORANGE }}>legal@soundbyte.cloud</a></p>
            <p style={{ color: 'rgba(255,255,255,0.7)', marginTop: '0.4rem' }}>🌐 SoundByte.cloud</p>
          </div>
        </Section>
      </div>

      {/* Footer */}
      <footer style={{ borderTop: '1px solid rgba(255,255,255,0.05)', padding: '2rem 1.5rem' }}>
        <div className="max-w-3xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '0.82rem' }}>© 2026 SoundByte.cloud</span>
          <div style={{ display: 'flex', gap: '1.5rem' }}>
            <a href="/Privacy" style={{ color: 'rgba(255,255,255,0.3)', fontSize: '0.82rem', textDecoration: 'none', transition: 'color 0.2s' }}
              onMouseEnter={e => e.target.style.color = TEAL}
              onMouseLeave={e => e.target.style.color = 'rgba(255,255,255,0.3)'}>Privacy</a>
            <a href="/Terms" style={{ color: ORANGE, fontSize: '0.82rem', textDecoration: 'none', fontWeight: 600 }}>Terms</a>
          </div>
        </div>
      </footer>
    </div>
  );
}