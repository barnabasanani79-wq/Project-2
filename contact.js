// Set this to your support address when deploying. An empty value opens a draft
// without a recipient so the user can choose one in their email application.
const CONTACT_EMAIL = '';
const contactForm = document.getElementById('contactForm');
const contactStatus = document.getElementById('contactStatus');
if (!CONTACT_EMAIL) contactStatus.textContent = 'Add a recipient in your email app before sending.';
function messageDraft() {
  const data = new FormData(contactForm);
  return {
    subject: 'Folio — ' + data.get('topic'),
    body: 'Name: ' + data.get('name') + '\nEmail: ' + data.get('email') + '\n\n' + data.get('message')
  };
}
contactForm.addEventListener('submit', event => {
  event.preventDefault();
  const draft = messageDraft();
  const link = 'mailto:' + CONTACT_EMAIL + '?subject=' + encodeURIComponent(draft.subject) + '&body=' + encodeURIComponent(draft.body);
  contactStatus.textContent = CONTACT_EMAIL ? 'Your email draft is ready to send.' : 'Your email draft is ready. Add the recipient in your email app.';
  window.location.href = link;
});
document.getElementById('copyMessage').addEventListener('click', async () => {
  if (!contactForm.reportValidity()) return;
  const draft = messageDraft();
  const text = draft.subject + '\n\n' + draft.body;
  try {
    await navigator.clipboard.writeText(text);
    contactStatus.textContent = 'Message copied to the clipboard.';
  } catch {
    const temporary = document.createElement('textarea');
    temporary.value = text;
    temporary.style.position = 'fixed';
    temporary.style.opacity = '0';
    document.body.appendChild(temporary);
    temporary.select();
    const copied = document.execCommand('copy');
    temporary.remove();
    contactStatus.textContent = copied ? 'Message copied to the clipboard.' : 'Copy was unavailable. Select and copy the message from the form.';
  }
});
