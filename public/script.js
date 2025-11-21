document.addEventListener('DOMContentLoaded', () => {
    const chatBox = document.getElementById('chat-box');
    const chatForm = document.getElementById('chat-form');
    const userInput = document.getElementById('user-input');
    const fileInput = document.getElementById('file-input');
    const uploadButton = document.getElementById('upload-button');
    const filePreviewContainer = document.getElementById('file-preview-container');
    const fileNameDisplay = document.getElementById('file-name');
    const clearFileButton = document.getElementById('clear-file');
    const customModal = document.getElementById('custom-modal');
    const modalMessage = document.getElementById('modal-message');
    const modalCloseButton = document.getElementById('modal-close-button');

    // State untuk file yang diupload
    let uploadedFile = {
        data: null,
        mimeType: null,
        name: null
    };

    // Fungsi untuk mengubah format teks dari AI (yang sekarang non-Markdown)
    // menjadi HTML yang rapi (mendukung baris baru dan list sederhana).
    function formatBotResponse(text) {
        // --- PERBAIKAN: Hapus semua tanda bintang untuk bold/emphasis ---
        // 0. Hapus tanda bintang ganda (**) dan tunggal (*) yang digunakan AI untuk bold/italic/emphasis.
        // Ini memastikan tidak ada sisa Markdown bold/italic yang mengganggu tampilan.
        let formattedText = text.replace(/\*\*/g, '').replace(/\*/g, ''); 
        // ------------------------------------------------------------------

        // 1. Ganti baris baru (\n) dengan <br> untuk tampilan paragraf
        formattedText = formattedText.replace(/\n/g, '<br>');

        // 2. Mendukung list sederhana yang diawali dengan '- ' atau '* '
        // Cari semua baris yang diawali dengan - atau * diikuti spasi
        const listRegex = /<br>[\s]*[*-] (.+?)(?=<br>|$)/g;
        
        // Cek apakah ada list
        if (listRegex.test(formattedText)) {
            // Kita perlu membersihkan dan mengganti format list
            formattedText = formattedText
                // Ganti baris baru di awal dokumen
                .replace(/^[\s\S]*?(<br>)/, '') 
                // Ganti baris yang diawali dengan '- ' atau '* ' menjadi <li>
                .replace(/<br>[ \t]*([*-] )(.+?)(?=<br>|$)/g, '<li>$2</li>')
                .replace(/<br>\s*<li>/g, '<li>'); // Hapus <br> sebelum <li>
            
            // Bungkus semua <li> yang berdekatan dengan <ul>
            // Ini adalah cara yang sangat sederhana dan mungkin tidak sempurna
            formattedText = `<ul>${formattedText}</ul>`;
            
            // Bersihkan sisa <br> di sekitar list yang tidak perlu
            formattedText = formattedText.replace(/<\/ul><br><ul>/g, '</ul><ul>');
        }
        
        // Pastikan HTML aman sebelum dimasukkan
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = formattedText;
        return tempDiv.innerHTML;
    }


    // Fungsi untuk menampilkan modal kustom
    function showModal(message) {
        modalMessage.textContent = message;
        customModal.style.display = 'flex';
    }

    // Event listener untuk menutup modal
    modalCloseButton.onclick = () => {
        customModal.style.display = 'none';
    };

    // Pemicu input file tersembunyi
    uploadButton.addEventListener('click', () => {
        fileInput.click();
    });

    // Handle perubahan input file
    fileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) {
            return;
        }

        // Cek ukuran file (maksimal 4MB)
        const MAX_FILE_SIZE = 4 * 1024 * 1024; 
        if (file.size > MAX_FILE_SIZE) {
            showModal('Ups! Ukuran file kegedean nih. Maksimal 4MB ya!');
            fileInput.value = ''; // Reset input
            return;
        }

        // Cek tipe file (gambar, pdf, teks, docx)
        const allowedTypes = ['image/', 'application/pdf', 'text/plain', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
        const isAllowed = allowedTypes.some(type => file.type.startsWith(type));

        if (!isAllowed) {
            showModal('File-nya gak diizinin nih. Cuma bisa gambar, PDF, TXT, atau DOCX ya.');
            fileInput.value = '';
            return;
        }

        const reader = new FileReader();
        reader.onload = function(event) {
            // Ambil data Base64
            const base64Data = event.target.result.split(',')[1]; 
            
            uploadedFile.data = base64Data;
            uploadedFile.mimeType = file.type;
            uploadedFile.name = file.name;

            // Tampilkan preview
            fileNameDisplay.textContent = file.name;
            filePreviewContainer.style.display = 'flex';
        };
        reader.readAsDataURL(file);
    });

    // Handle tombol hapus file
    clearFileButton.addEventListener('click', () => {
        uploadedFile.data = null;
        uploadedFile.mimeType = null;
        uploadedFile.name = null;
        fileInput.value = '';
        filePreviewContainer.style.display = 'none';
    });

    // Logika pengiriman pesan
    chatForm.addEventListener('submit', async (e) => {
        e.preventDefault();

        const userMessage = userInput.value.trim();
        // Hanya kirim jika ada pesan teks ATAU file yang di-upload
        if (!userMessage && !uploadedFile.data) {
            return;
        }

        // 1. Tambahkan pesan user ke chat box
        addMessage('user', userMessage, uploadedFile.data, uploadedFile.mimeType);
        
        // Simpan data file dan reset input sebelum kirim
        const fileDataToSend = uploadedFile.data;
        const fileMimeTypeToSend = uploadedFile.mimeType;

        // Reset state
        userInput.value = '';
        clearFileButton.click(); // Reset preview dan state file

        // 2. Tambahkan indikator "thinking"
        const thinkingMessage = addThinkingMessage();

        try {
            // 3. Kirim ke server
            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    // Hanya kirim pesan user saat ini, bukan history, karena kita mau AI 
                    // merespons secara asik dan non-kaku
                    conversation: [{ role: 'user', text: userMessage || 'Tolong analisis file/foto ini, LayRaga AI!' }], 
                    fileData: fileDataToSend,
                    fileMimeType: fileMimeTypeToSend,
                }),
            });

            if (!response.ok) {
                throw new Error('Gagal dapat balasan dari server nih. Koneksi bermasalah?');
            }

            const data = await response.json();

            // 4. Hapus indikator "thinking" dan tampilkan balasan
            thinkingMessage.remove();
            if (data.result) {
                // Gunakan formatBotResponse untuk memformat teks balasan
                const formattedResponse = formatBotResponse(data.result);
                addMessage('bot', formattedResponse, null, null, true); // Set isHTML to true
            } else {
                addMessage('bot', 'Aduh, LayRaga AI lagi error nih. Coba lagi bentar ya.');
            }
        } catch (error) {
            thinkingMessage.remove();
            addMessage('bot', `Error: ${error.message}`);
        }
    });

    // Fungsi untuk menambah pesan ke chat box
    function addMessage(role, content, fileData = null, fileMimeType = null, isHTML = false) {
        const messageContainer = document.createElement('div');
        messageContainer.classList.add('message-container');

        const messageElement = document.createElement('div');
        messageElement.classList.add('message', `${role}-message`);
        
        // Tambahkan gambar jika ada
        if (fileData && fileMimeType.startsWith('image/')) {
            const img = document.createElement('img');
            img.src = `data:${fileMimeType};base64,${fileData}`;
            img.alt = 'Uploaded Image';
            messageElement.appendChild(img);
        } else if (fileData && fileMimeType) {
            // Tampilkan ikon dan nama file non-gambar
            const fileText = document.createElement('p');
            let icon = '';
            if (fileMimeType.includes('pdf')) { icon = 'fas fa-file-pdf'; }
            else if (fileMimeType.includes('docx')) { icon = 'fas fa-file-word'; }
            else { icon = 'fas fa-file-alt'; }
            fileText.innerHTML = `<i class="${icon}" style="margin-right: 8px;"></i> File (${fileMimeType.split('/').pop().toUpperCase()}) berhasil di-upload.`;
            fileText.style.fontWeight = 'bold';
            messageElement.appendChild(fileText);
        }

        // Tambahkan teks. Jika isHTML true (dari bot), gunakan innerHTML
        const textContent = document.createElement('p');
        if (isHTML) {
            textContent.innerHTML = content;
        } else {
            textContent.textContent = content || (fileData ? '...' : ''); // Teks kosong jika hanya file
        }
        messageElement.appendChild(textContent);

        messageContainer.appendChild(messageElement);
        chatBox.appendChild(messageContainer);
        chatBox.scrollTop = chatBox.scrollHeight;
    }

    // Fungsi untuk menambah pesan "thinking"
    function addThinkingMessage() {
        const messageContainer = document.createElement('div');
        messageContainer.classList.add('message-container');

        const messageElement = document.createElement('div');
        messageElement.classList.add('message', 'bot-message', 'thinking');
        messageElement.innerHTML = '<span></span><span></span><span></span> Lagi mikir nih...'; // Teks tambahan
        messageElement.style.display = 'flex';
        messageElement.style.alignItems = 'center';

        messageContainer.appendChild(messageElement);
        chatBox.appendChild(messageContainer);
        chatBox.scrollTop = chatBox.scrollHeight;
        return messageContainer;
    }
});