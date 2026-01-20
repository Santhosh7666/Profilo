document.addEventListener('DOMContentLoaded', function() {

    const API_BASE = '/api'; // This is the only line that was changed
    const TOKEN_KEY = 'profilo_jwt';
    let authToken = localStorage.getItem(TOKEN_KEY) || null;
    let currentUser = null;

    // --- FAKE DATA ---
    const mockDocuments = {
        marksheet: [
            { name: '10th_Marksheet.pdf', type: 'pdf', url: '#' },
            { name: '12th_Science.pdf', type: 'pdf', url: '#' },
            { name: 'Semester_1_Grades.jpg', type: 'image', url: 'https://placehold.co/600x400/3a3a50/e0e0e0?text=Semester+1+Grades' },
        ],
        personal: [
            { name: 'Birth_Certificate.pdf', type: 'pdf', url: '#' },
            { name: 'Passport_Photo.jpg', type: 'image', url: 'https://placehold.co/400x400/3a3a50/e0e0e0?text=Passport+Photo' },
            { name: 'Aadhaar_Card.pdf', type: 'pdf', url: '#' },
            { name: 'Resume_2024.pdf', type: 'pdf', url: '#' },
            { name: 'Coding_Certificate.jpg', type: 'image', url: 'https://placehold.co/600x400/3a3a50/e0e0e0?text=Certificate' },
        ],
        others: [
            { name: 'Internship_Offer.pdf', type: 'pdf', url: '#' },
            { name: 'Project_Synopsis.pdf', type: 'pdf', url: '#' },
        ]
    };

    // --- ELEMENT SELECTORS ---
    const loader = document.getElementById('loader');
    const loginPage = document.getElementById('login-page');
    const dashboardPage = document.getElementById('dashboard-page');
    const loginForm = document.getElementById('login-form');
    const logoutButton = document.getElementById('logout-button');
    const navLinks = document.querySelectorAll('.nav-link');
    const contentPages = document.querySelectorAll('.page-content');
    const headerTitle = document.getElementById('header-title');
    const actionButtons = document.querySelectorAll('.action-btn');
    const modal = document.getElementById('doc-viewer-modal');
    const modalTitle = document.getElementById('modal-title');
    const modalBody = document.getElementById('modal-body');
    const closeModalBtn = document.querySelector('.close-modal-btn');
    
    // Confirmation modal elements
    const confirmModal = document.getElementById('confirm-modal');
    const confirmTitle = document.getElementById('confirm-title');
    const confirmMessage = document.getElementById('confirm-message');
    const confirmYesBtn = document.getElementById('confirm-yes');
    const confirmNoBtn = document.getElementById('confirm-no');
    const toggleRegister = document.getElementById('toggle-register')
    const nameRow = document.getElementById('name-row')
    const authSubmit = document.getElementById('auth-submit')
    const welcomeName = document.getElementById('welcome-name')

    const emailInput = document.getElementById('email')
    const passwordInput = document.getElementById('password')
    const nameInput = document.getElementById('name')
    const togglePasswordBtn = document.getElementById('toggle-password')
    const passwordFeedback = document.getElementById('password-feedback')

    const msInput = document.getElementById('marksheet-upload')
    const personalInput = document.getElementById('personal-upload')
    const othersInput = document.getElementById('others-upload')

    const bioFullname = document.getElementById('bio-fullname')
    const bioDob = document.getElementById('bio-dob')
    const bioPhone = document.getElementById('bio-phone')
    const bioEmail = document.getElementById('bio-email')
    const bioAddress = document.getElementById('bio-address')
    const bioSkills = document.getElementById('bio-skills')
    const bioSave = document.getElementById('bio-save')

    const grids = {
        marksheet: document.getElementById('marksheet-grid'),
        personal: document.getElementById('personal-grid'),
        others: document.getElementById('others-grid')
    }

    async function api(path, options={}){
        const headers = options.headers || {}
        if(authToken) headers['Authorization'] = `Bearer ${authToken}`
        if(!(options.body instanceof FormData)) headers['Content-Type'] = headers['Content-Type'] || 'application/json'
        const res = await fetch(`${API_BASE}${path}`, { ...options, headers })
        if(!res.ok){
            const err = await res.json().catch(()=>({ error: 'Request failed' }))
            throw new Error(err.error || 'Request failed')
        }
        const ct = res.headers.get('content-type') || ''
        if(ct.includes('application/json')) return res.json()
        return res
    }

    async function tryResume(){
        if(!authToken) return false
        try{
            const { user, bio } = await api('/auth/me')
            currentUser = user
            welcomeName.textContent = `Welcome, ${user.name}`
            emailInput.value = user.email
            bioEmail.value = user.email
            applyBio(bio)
            loginPage.classList.add('hidden')
            dashboardPage.classList.remove('hidden')
            await refreshAll()
            return true
        }catch(e){
            localStorage.removeItem(TOKEN_KEY)
            authToken = null
            return false
        }
    }

    function applyBio(bio){
        bioFullname.value = bio.fullname || ''
        bioDob.value = bio.dob || ''
        bioPhone.value = bio.phone || ''
        bioEmail.value = currentUser?.email || ''
        bioAddress.value = bio.address || ''
        bioSkills.value = bio.skills || ''
    }

    // --- FUNCTIONS ---

    async function renderDocuments(documents, gridContainer) {
        gridContainer.innerHTML = ''; 
        if (documents.length === 0) {
            gridContainer.innerHTML = '<p>No documents in this category yet.</p>';
            return;
        }

        for (const doc of documents) {
            const iconClass = doc.type === 'pdf' ? 'fas fa-file-pdf pdf' : (doc.type === 'image' ? 'fas fa-file-image image' : 'fas fa-file file');
            const card = document.createElement('div');
            card.className = 'document-card';
            
            // For images and PDFs, show preview; for others, show icon
            const iconElement = document.createElement('i');
            iconElement.className = `file-icon ${iconClass}`;
            if (doc.type === 'image' || doc.type === 'pdf') {
                iconElement.style.display = 'none';
            }
            
            const nameElement = document.createElement('p');
            nameElement.className = 'file-name';
            nameElement.textContent = doc.name;
            
            // Create preview container for images and PDFs
            if (doc.type === 'image' || doc.type === 'pdf') {
                const previewContainer = document.createElement('div');
                previewContainer.className = 'doc-preview';
                previewContainer.style.display = 'none';
                
                // For images, create img element
                if (doc.type === 'image') {
                    const imgElement = document.createElement('img');
                    imgElement.className = 'doc-thumbnail';
                    imgElement.alt = doc.name;
                    
                    // Fetch image with auth and create blob URL
                    try {
                        const headers = {};
                        if (authToken) {
                            headers['Authorization'] = `Bearer ${authToken}`;
                        }
                        const res = await fetch(`${API_BASE}/documents/${doc.id}/view`, { headers });
                        if (!res.ok) {
                            throw new Error(`Failed to load image: ${res.status}`);
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        imgElement.src = url;
                        
                        // Handle image load success
                        imgElement.onload = () => {
                            previewContainer.style.display = 'block';
                            iconElement.style.display = 'none';
                        };
                        
                        // Handle image load error
                        imgElement.onerror = () => {
                            console.error('Failed to display image');
                            previewContainer.style.display = 'none';
                            iconElement.style.display = 'block';
                        };
                        
                        // Store blob URL for cleanup if needed
                        imgElement.dataset.blobUrl = url;
                    } catch (e) {
                        console.error('Failed to load image:', e);
                        previewContainer.style.display = 'none';
                        iconElement.style.display = 'block';
                    }
                    
                    previewContainer.appendChild(imgElement);
                }
                
                // For PDFs, create iframe preview
                if (doc.type === 'pdf') {
                    const iframeElement = document.createElement('iframe');
                    iframeElement.className = 'doc-pdf-preview';
                    iframeElement.setAttribute('frameborder', '0');
                    
                    // Fetch PDF with auth and create blob URL
                    try {
                        const headers = {};
                        if (authToken) {
                            headers['Authorization'] = `Bearer ${authToken}`;
                        }
                        const res = await fetch(`${API_BASE}/documents/${doc.id}/view`, { headers });
                        if (!res.ok) {
                            throw new Error(`Failed to load PDF: ${res.status}`);
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        iframeElement.src = url;
                        
                        // Handle iframe load success
                        iframeElement.onload = () => {
                            previewContainer.style.display = 'block';
                            iconElement.style.display = 'none';
                        };
                        
                        // Handle iframe load error
                        iframeElement.onerror = () => {
                            console.error('Failed to display PDF');
                            previewContainer.style.display = 'none';
                            iconElement.style.display = 'block';
                        };
                        
                        // Store blob URL for cleanup if needed
                        iframeElement.dataset.blobUrl = url;
                    } catch (e) { 
                        console.error('Failed to load PDF:', e);
                        previewContainer.style.display = 'none';
                        iconElement.style.display = 'block';
                    }
                    
                    previewContainer.appendChild(iframeElement);
                }
                
                card.appendChild(previewContainer);
            }
            
            card.appendChild(iconElement);
            card.appendChild(nameElement);
            
            const actionsDiv = document.createElement('div');
            actionsDiv.className = 'doc-actions';
            actionsDiv.innerHTML = `
                <button class="view-btn" title="Preview"><i class="fas fa-eye"></i></button>
                <button class="download-btn" title="Download"><i class="fas fa-download"></i></button>
                <button class="rename-btn" title="Rename"><i class="fas fa-pen"></i></button>
                <button class="delete-btn" title="Delete"><i class="fas fa-trash"></i></button>
            `;
            card.appendChild(actionsDiv);
            
            gridContainer.appendChild(card);

            // Add event listener for viewing
            card.querySelector('.view-btn').addEventListener('click', (e) => {
                e.stopPropagation();
                openModal(doc);
            });
            card.querySelector('.download-btn').addEventListener('click', async (e)=>{
                e.stopPropagation()
                const res = await api(`/documents/${doc.id}/download`)
                const blob = await res.blob()
                const url = URL.createObjectURL(blob)
                const a = document.createElement('a')
                a.href = url
                a.download = doc.name
                document.body.appendChild(a)
                a.click()
                a.remove()
                URL.revokeObjectURL(url)
            })
            card.querySelector('.rename-btn').addEventListener('click', async (e)=>{
                e.stopPropagation()
                const name = prompt('New name', doc.name)
                if(!name) return
                await api(`/documents/${doc.id}`, { method: 'PUT', body: JSON.stringify({ name }) })
                await refreshAll()
            })
            card.querySelector('.delete-btn').addEventListener('click', async (e)=>{
                e.stopPropagation()
                showConfirmModal('Delete Document', `Are you sure you want to delete "${doc.name}"? This action cannot be undone.`, async () => {
                    try {
                        await api(`/documents/${doc.id}`, { method: 'DELETE' })
                        await refreshAll()
                        showToast('Document deleted successfully', 'success')
                    } catch (err) {
                        showToast(err.message || 'Failed to delete document', 'error')
                    }
                })
            })
        }
    }
    
    async function openModal(doc) {
        modalTitle.textContent = doc.name;
        modalBody.innerHTML = '<div style="text-align: center; padding: 20px;"><div class="spinner" style="width: 40px; height: 40px; margin: 0 auto;"></div></div>';
        modal.classList.remove('hidden');
        
        try {
            const headers = {};
            if (authToken) {
                headers['Authorization'] = `Bearer ${authToken}`;
            }
            const res = await fetch(`${API_BASE}/documents/${doc.id}/view`, { headers });
            if (!res.ok) {
                throw new Error(`Failed to load: ${res.status}`);
            }
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            
            if (doc.type === 'image') {
                // Show image
                modalBody.innerHTML = `<img src="${url}" alt="Preview of ${doc.name}" style="max-width: 100%; max-height: 80vh; height: auto; border-radius: 8px; display: block; margin: 0 auto;">`;
            } else if (doc.type === 'pdf') {
                // Show PDF in iframe
                modalBody.innerHTML = `<iframe src="${url}" style="width: 100%; height: 80vh; border: none; border-radius: 8px; display: block;"></iframe><p style="color: var(--text-secondary); margin-top: 15px; text-align: center;">If PDF doesn't load, you can download it using the download button.</p>`;
            } else if (doc.mime && doc.mime.startsWith('text/')) {
                // Show text files
                const text = await blob.text();
                modalBody.innerHTML = `<pre style="background: var(--component-bg); padding: 20px; border-radius: 8px; overflow: auto; max-height: 70vh; white-space: pre-wrap; word-wrap: break-word; color: var(--text-color); font-family: 'Courier New', monospace;">${text}</pre>`;
                URL.revokeObjectURL(url);
            } else {
                // For other files, try to show as object or provide info
                // Try to display in object tag for supported types
                if (doc.mime && (doc.mime.startsWith('video/') || doc.mime.startsWith('audio/') || doc.mime === 'application/pdf')) {
                    modalBody.innerHTML = `<object data="${url}" type="${doc.mime}" style="width: 100%; height: 70vh; border-radius: 8px;">
                        <div style="text-align: center; padding: 40px;">
                            <i class="fas fa-file" style="font-size: 64px; color: var(--text-secondary); margin-bottom: 20px;"></i>
                            <p style="color: var(--text-secondary); margin-bottom: 10px; font-size: 1.1em;">${doc.name}</p>
                            <p style="color: var(--text-secondary); font-size: 0.9em;">Type: ${doc.mime}</p>
                            <p style="color: var(--text-secondary); margin-top: 30px;">Preview is not available for this file type.</p>
                            <p style="color: var(--text-secondary); margin-top: 10px; font-size: 0.9em;">You can download it using the download button.</p>
                        </div>
                    </object>`;
                } else {
                    modalBody.innerHTML = `<div style="text-align: center; padding: 40px;">
                        <i class="fas fa-file" style="font-size: 64px; color: var(--text-secondary); margin-bottom: 20px;"></i>
                        <p style="color: var(--text-secondary); margin-bottom: 10px; font-size: 1.1em;">${doc.name}</p>
                        <p style="color: var(--text-secondary); font-size: 0.9em;">Type: ${doc.mime || 'Unknown'}</p>
                        <p style="color: var(--text-secondary); font-size: 0.9em; margin-top: 10px;">Size: ${(doc.size / 1024).toFixed(2)} KB</p>
                        <p style="color: var(--text-secondary); margin-top: 30px;">Preview is not available for this file type.</p>
                        <p style="color: var(--text-secondary); margin-top: 10px; font-size: 0.9em;">You can download it using the download button.</p>
                    </div>`;
                    URL.revokeObjectURL(url);
                }
            }
        } catch (e) {
            modalBody.innerHTML = `<div style="text-align: center; padding: 40px;">
                <i class="fas fa-exclamation-circle" style="font-size: 48px; color: var(--danger-color); margin-bottom: 20px;"></i>
                <p style="color: var(--danger-color);">Failed to load file: ${e.message}</p>
                <p style="color: var(--text-secondary); margin-top: 10px;">Please try again or download the file.</p>
            </div>`;
        }
    }

    function closeModal() {
        modal.classList.add('hidden');
    }

    // Custom confirmation modal function
    let confirmCallback = null;
    function showConfirmModal(title, message, onConfirm) {
        confirmTitle.textContent = title;
        confirmMessage.textContent = message;
        confirmCallback = onConfirm;
        confirmModal.classList.remove('hidden');
    }
    
    // Confirmation button handlers
    confirmYesBtn.addEventListener('click', () => {
        confirmModal.classList.add('hidden');
        if (confirmCallback) {
            confirmCallback();
            confirmCallback = null;
        }
    });
    
    confirmNoBtn.addEventListener('click', () => {
        confirmModal.classList.add('hidden');
        confirmCallback = null;
    });
    
    // Close confirmation modal on background click
    confirmModal.addEventListener('click', (e) => {
        if (e.target === confirmModal) {
            confirmModal.classList.add('hidden');
            confirmCallback = null;
        }
    });

    function switchPage(pageId) {
        contentPages.forEach(page => page.classList.add('hidden'));
        const targetPage = document.getElementById(`${pageId}-content`);
        if (targetPage) {
            targetPage.classList.remove('hidden');
        }

        navLinks.forEach(link => {
            link.classList.remove('active');
            if (link.dataset.page === pageId) {
                link.classList.add('active');
                const span = link.querySelector('span');
                headerTitle.textContent = span ? span.textContent : 'Dashboard';
            }
        });
    }

    function animateCounters() {
        const counters = document.querySelectorAll('.stat-info h2');
        counters.forEach(counter => {
            const target = +counter.getAttribute('data-target');
            const speed = 200; // Lower is faster
            
            const updateCount = () => {
                const count = +counter.innerText;
                const increment = target / speed;
                
                if (count < target) {
                    counter.innerText = Math.ceil(count + increment);
                    setTimeout(updateCount, 10);
                } else {
                    counter.innerText = target;
                }
            };
            updateCount();
        });
    }


    // --- EVENT LISTENERS ---

    let isRegister = false
    toggleRegister.addEventListener('click', (e)=>{
        e.preventDefault()
        isRegister = !isRegister
        nameRow.classList.toggle('hidden', !isRegister)
        authSubmit.textContent = isRegister ? 'Create Account' : 'Login'
        toggleRegister.textContent = isRegister ? 'Have an account? Login' : 'New here? Create an account'
    })

    // Password visibility toggle
    togglePasswordBtn.addEventListener('click', (e) => {
        e.preventDefault();
        const type = passwordInput.getAttribute('type') === 'password' ? 'text' : 'password';
        passwordInput.setAttribute('type', type);
        togglePasswordBtn.classList.toggle('fa-eye');
        togglePasswordBtn.classList.toggle('fa-eye-slash');
    });

    // Real-time password validation feedback (for login) with debounce
    let validationTimeout = null;
    passwordInput.addEventListener('input', () => {
        clearTimeout(validationTimeout);
        if (!isRegister && emailInput.value.trim() && passwordInput.value.length >= 3) {
            passwordFeedback.textContent = 'Checking...';
            passwordFeedback.className = 'password-feedback password-checking';
            
            validationTimeout = setTimeout(async () => {
                try {
                    const testRes = await fetch(`${API_BASE}/auth/login`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            email: emailInput.value.trim(),
                            password: passwordInput.value
                        })
                    });
                    
                    if (testRes.ok) {
                        passwordFeedback.textContent = '✓ Password is correct';
                        passwordFeedback.className = 'password-feedback password-valid';
                    } else {
                        const errorData = await testRes.json().catch(() => ({ error: 'Invalid' }));
                        passwordFeedback.textContent = '✗ Password is incorrect';
                        passwordFeedback.className = 'password-feedback password-invalid';
                    }
                } catch (e) {
                    passwordFeedback.className = 'password-feedback hidden';
                }
            }, 500); // Wait 500ms after user stops typing
        } else {
            passwordFeedback.className = 'password-feedback hidden';
        }
    });

    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        loader.style.display = 'flex';
        passwordFeedback.className = 'password-feedback hidden';
        try{
            let data
            if(isRegister){
                data = await api('/auth/register', { method: 'POST', body: JSON.stringify({ email: emailInput.value.trim(), password: passwordInput.value, name: nameInput.value.trim() }) })
            } else {
                data = await api('/auth/login', { method: 'POST', body: JSON.stringify({ email: emailInput.value.trim(), password: passwordInput.value }) })
            }
            authToken = data.token
            localStorage.setItem(TOKEN_KEY, authToken)
            currentUser = data.user
            welcomeName.textContent = `Welcome, ${currentUser.name}`
            bioEmail.value = currentUser.email
            loginPage.classList.add('hidden');
            dashboardPage.classList.remove('hidden');
            await refreshAll()
        }catch(err){
            showToast(err.message || 'Action failed', 'error')
            passwordFeedback.textContent = `✗ ${err.message || 'Invalid credentials'}`;
            passwordFeedback.className = 'password-feedback password-invalid';
        } finally {
            loader.style.display = 'none';
        }
    });

    logoutButton.addEventListener('click', () => {
        localStorage.removeItem(TOKEN_KEY)
        authToken = null
        currentUser = null
        dashboardPage.classList.add('hidden');
        loginPage.classList.remove('hidden');
    });

    navLinks.forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            switchPage(link.dataset.page);
        });
    });
    
    actionButtons.forEach(button => {
        button.addEventListener('click', (e) => {
            e.preventDefault();
            switchPage(button.dataset.page);
        });
    });
    
    closeModalBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    // Drag and drop functionality for upload boxes
    document.querySelectorAll('.upload-box').forEach(box => {
        box.addEventListener('dragover', (e) => {
            e.preventDefault();
            box.classList.add('drag-over');
        });
        box.addEventListener('dragleave', () => {
            box.classList.remove('drag-over');
        });
        box.addEventListener('drop', (e) => {
            e.preventDefault();
            box.classList.remove('drag-over');
            const input = box.parentElement.querySelector('.file-input')
            if(input){ input.files = e.dataTransfer.files; handleUploadForInput(input) }
        });
    });

    async function handleUploadForInput(input){
        const category = input.id.split('-')[0] // marksheet | personal | others
        const files = Array.from(input.files)
        for(const file of files){
            const form = new FormData()
            form.append('file', file)
            form.append('category', category)
            await api('/documents', { method: 'POST', body: form })
        }
        await refreshAll()
        input.value = ''
    }

    msInput.addEventListener('change', ()=> handleUploadForInput(msInput))
    personalInput.addEventListener('change', ()=> handleUploadForInput(personalInput))
    othersInput.addEventListener('change', ()=> handleUploadForInput(othersInput))

    bioSave.addEventListener('click', async ()=>{
        try{
            await api('/bio', { method: 'PUT', body: JSON.stringify({
                fullname: bioFullname.value.trim(),
                dob: bioDob.value,
                phone: bioPhone.value.trim(),
                address: bioAddress.value.trim(),
                skills: bioSkills.value.trim()
            }) })
            showToast('Bio saved', 'success')
        }catch(e){ showToast(e.message, 'error') }
    })

    async function refreshAll(){
        // documents
        const { documents } = await api('/documents')
        const byCat = { marksheet: [], personal: [], others: [] }
        documents.forEach(d=> { if(byCat[d.category]) byCat[d.category].push(d) })
        await renderDocuments(byCat.marksheet, grids.marksheet)
        await renderDocuments(byCat.personal, grids.personal)
        await renderDocuments(byCat.others, grids.others)

        // counters
        document.querySelector('#home-content .stat-info h2[data-target]')?.setAttribute('data-target', String(byCat.marksheet.length))
        document.querySelectorAll('#home-content .stat-info h2')[0].setAttribute('data-target', String(byCat.marksheet.length))
        document.querySelectorAll('#home-content .stat-info h2')[1].setAttribute('data-target', String(byCat.personal.length))
        document.querySelectorAll('#home-content .stat-info h2')[2].setAttribute('data-target', String(byCat.others.length))
        animateCounters()
        showToast('Data refreshed', 'success')
    }

    // Try resume session on load
    tryResume()

    // Toasts
    const toastContainer = document.getElementById('toast-container')
    function showToast(text, kind='success'){
        if(!toastContainer) return
        const el = document.createElement('div')
        el.className = `toast ${kind}`
        el.innerHTML = `<i class="fas ${kind==='success'?'fa-check-circle':'fa-circle-exclamation'}"></i><span>${text}</span>`
        toastContainer.appendChild(el)
        setTimeout(()=> { el.style.opacity='0'; setTimeout(()=> el.remove(), 300) }, 2500)
    }


    // --- INITIALIZATION ---
    window.addEventListener('load', () => {
        setTimeout(() => {
            loader.style.display = 'none';
        }, 500); // Simulate initial loading time
    });
    
    (async () => {
        await renderDocuments(mockDocuments.marksheet, document.getElementById('marksheet-grid'));
        await renderDocuments(mockDocuments.personal, document.getElementById('personal-grid'));
        await renderDocuments(mockDocuments.others, document.getElementById('others-grid'));
    })();
    
    switchPage('home');
});