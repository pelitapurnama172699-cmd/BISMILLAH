// ===== KONFIGURASI =====
const WORKER_URL = "https://bert.pelitapurnama172699.workers.dev";
const MARKUP = 3000;
const PROVIDER_UTAMA = "XLA";

let semuaProduk = [];
let providerAktif = PROVIDER_UTAMA;
let semuaProvider = [];
let grupData = {};

// State modal
let paketDipilih = null;
let lastNamaPaket = "";

// ===== HITUNG HARGA JUAL =====
function hitungHargaJual(hargaModal) {
    const total = hargaModal + MARKUP;
    return Math.ceil(total / 1000) * 1000;
}

// ===== PARSE AREA 1-4 =====
function parseArea(description) {
    if (!description) return {};
    const hasil = {};
    const regex = /area\s*([1-4])\s*[:=]?\s*([^\n\r]+)/gi;
    let m;
    while ((m = regex.exec(description)) !== null) {
        const areaKe = m[1];
        let isi = m[2].trim();
        isi = isi.replace(/noted.*$/i, "").trim();
        if (isi) hasil[areaKe] = isi;
    }
    return hasil;
}

// ===== LABEL KOLOM: Area 2 -> MADURA =====
function labelArea(ke) {
    return ke === "2" ? "MADURA" : ("Area " + ke);
}

// ===== EKSTRAK DAFTAR GB =====
function ekstrakDaftarGB(p) {
    const daftar = [];
    const text = (p.name || "") + " " + (p.description || "");
    const regex = /(\d+(?:[.,]\d+)?)(?:\s*-\s*(\d+(?:[.,]\d+)?))?\s*GB/gi;
    let m;
    while ((m = regex.exec(text)) !== null) {
        const a = parseFloat(m[1]);
        const b = m[2] ? parseFloat(m[2]) : null;
        daftar.push(a);
        if (b) daftar.push(b);
    }
    if (daftar.length === 0) {
        const mk = (p.kode || "").match(/(\d+)/);
        if (mk) daftar.push(parseInt(mk[1], 10));
    }
    return daftar;
}

// ===== MUAT PRODUK =====
async function muatProduk() {
    const listEl = document.getElementById("paketList");
    listEl.innerHTML = "<p style='color:#aaa;text-align:center;'>Memuat katalog paket...</p>";

    try {
        const res = await fetch(WORKER_URL + "/products");
        const json = await res.json();

        if (!json.success) {
            listEl.innerHTML = "<p style='color:#e57373;text-align:center;'>Gagal memuat katalog: " + (json.message || "unknown") + "</p>";
            return;
        }

        semuaProduk = json.data.products || [];
        if (semuaProduk.length === 0) {
            listEl.innerHTML = "<p style='color:#aaa;text-align:center;'>Belum ada paket tersedia.</p>";
            return;
        }

        grupData = {};
        semuaProduk.forEach((p) => {
            let grup = (p.group || "").trim().toUpperCase();
            if (!grup) {
                grup = (p.kode || "LAIN").replace(/[0-9].*$/, "").toUpperCase() || "LAIN";
            }
            if (!grupData[grup]) grupData[grup] = [];
            grupData[grup].push(p);
        });

        semuaProvider = Object.keys(grupData).sort((a, b) => {
            if (a === PROVIDER_UTAMA) return -1;
            if (b === PROVIDER_UTAMA) return 1;
            return a.localeCompare(b);
        });

        providerAktif = semuaProvider.includes(PROVIDER_UTAMA) ? PROVIDER_UTAMA : semuaProvider[0];

        renderProviderTabs();
        renderKatalog();
    } catch (err) {
        listEl.innerHTML = "<p style='color:#e57373;text-align:center;'>Koneksi gagal memuat katalog.</p>";
        console.error(err);
    }
}

// ===== RENDER TAB PROVIDER =====
function renderProviderTabs() {
    const tabsEl = document.getElementById("providerTabs");
    tabsEl.innerHTML = "";

    semuaProvider.forEach((grup) => {
        const btn = document.createElement("button");
        btn.className = "provider-tab" + (grup === providerAktif ? " active" : "");
        const total = grupData[grup].length;
        btn.innerHTML = `${grup} <span class="tab-count">(${total})</span>`;
        btn.onclick = () => {
            providerAktif = grup;
            renderProviderTabs();
            renderKatalog();
        };
        tabsEl.appendChild(btn);
    });
}

// ===== RENDER KATALOG =====
function renderKatalog() {
    const listEl = document.getElementById("paketList");
    const cariGB = parseFloat(document.getElementById("cariGB").value) || null;

    let items = grupData[providerAktif] || [];

    if (cariGB !== null) {
        items = items.filter((p) => {
            const daftar = ekstrakDaftarGB(p);
            if (daftar.length === 0) return false;
            const toleransi = Math.max(2, cariGB * 0.15);
            return daftar.some((gb) => Math.abs(gb - cariGB) <= toleransi);
        });
    }

    const isReady = (p) => (p.stockCount ?? p.stock ?? 0) > 0 || p.unlimitedStock === true;
    items = items.slice().sort((a, b) => {
        const ra = isReady(a) ? 0 : 1;
        const rb = isReady(b) ? 0 : 1;
        if (ra !== rb) return ra - rb;
        return a.price - b.price;
    });

    const ready = items.filter(isReady);
    const habis = items.filter((p) => !isReady(p));

    listEl.innerHTML = "";

    const judul = document.createElement("h3");
    judul.className = "grup-title";
    judul.innerHTML = `<span class="grup-dot"></span> ${providerAktif} <span class="grup-count">(${ready.length} ready${habis.length ? ", " + habis.length + " habis" : ""})</span>`;
    listEl.appendChild(judul);

    if (items.length === 0) {
        const empty = document.createElement("p");
        empty.className = "empty-note";
        empty.innerText = "Tidak ada paket yang cocok dengan pencarian kuota.";
        listEl.appendChild(empty);
        return;
    }

    const gridReady = document.createElement("div");
    gridReady.className = "paket-grid";
    ready.forEach((p) => gridReady.appendChild(buatKartuPaket(p, true)));
    listEl.appendChild(gridReady);

    if (habis.length > 0) {
        const subHabis = document.createElement("div");
        subHabis.className = "habis-subtitle";
        subHabis.innerText = "Stok Habis — bisa Pre-Order";
        listEl.appendChild(subHabis);

        const gridHabis = document.createElement("div");
        gridHabis.className = "paket-grid";
        habis.forEach((p) => gridHabis.appendChild(buatKartuPaket(p, false)));
        listEl.appendChild(gridHabis);
    }
}

// ===== BUAT KARTU PAKET =====
function buatKartuPaket(p, tersedia) {
    const card = document.createElement("div");
    card.className = "paket" + (tersedia ? "" : " paket-habis");

    const hargaJual = hitungHargaJual(p.price);
    const namaAman = (p.name || "Paket").replace(/'/g, "\\'");
    const areaData = parseArea(p.description);

    let detailArea = "";
    if (Object.keys(areaData).length > 0) {
        detailArea = `<div class="area-list">`;
        ["1", "2", "3", "4"].forEach((a) => {
            if (areaData[a]) {
                detailArea += `<div class="area-item"><span class="area-label">${labelArea(a)}</span><span class="area-val">${areaData[a]}</span></div>`;
            }
        });
        detailArea += `</div>`;
    } else if (p.description) {
        let desc = p.description.replace(/\r?\n/g, "<br>");
        detailArea = `<p class="paket-desc">${desc}</p>`;
    }

    const tagText = p.kode || p.group || "Paket";

    card.innerHTML = `
        <span class="paket-tag">${tagText}</span>
        <h3>${p.name || "Paket Data"}</h3>
        <p class="harga">Rp ${hargaJual.toLocaleString("id-ID")}</p>
        <p class="stok-info">${tersedia ? "Stok: " + (p.stockCount ?? p.stock) : "Stok Habis"}</p>
        ${detailArea}
        <button ${tersedia ? "" : "disabled"}
            onclick="bukaModal('${p.id}', '${namaAman}', ${hargaJual})">
            ${tersedia ? "Beli Sekarang" : "Tidak Tersedia"}
        </button>
    `;

    return card;
}

// ===== BUKA MODAL =====
function bukaModal(productId, namaPaket, hargaJual) {
    paketDipilih = { productId, nama: namaPaket, harga: hargaJual };
    lastNamaPaket = namaPaket;

    const modal = document.getElementById("modalBeli");
    document.getElementById("modalNamaPaket").innerText = namaPaket;
    document.getElementById("modalHarga").innerText = "Rp " + hargaJual.toLocaleString("id-ID");
    document.getElementById("inputNomor").value = "";
    document.getElementById("modalError").innerText = "";
    document.getElementById("btnLanjut").disabled = false;
    document.getElementById("btnLanjut").innerText = "Lanjutkan Pembayaran";

    const produk = semuaProduk.find((p) => p.id === productId);
    const detailEl = document.getElementById("modalDetail");
    if (produk) {
        const areaData = parseArea(produk.description);
        if (Object.keys(areaData).length > 0) {
            let isi = "";
            ["1", "2", "3", "4"].forEach((a) => {
                if (areaData[a]) isi += `${labelArea(a)}: ${areaData[a]}\n`;
            });
            detailEl.innerText = isi.trim();
        } else if (produk.description) {
            detailEl.innerText = produk.description;
        } else {
            detailEl.innerText = produk.name || "";
        }
    } else {
        detailEl.innerText = "";
    }

    modal.classList.add("show");
    setTimeout(() => document.getElementById("inputNomor").focus(), 250);
}

// ===== TUTUP MODAL =====
function tutupModal() {
    document.getElementById("modalBeli").classList.remove("show");
    paketDipilih = null;
}

// ===== LANJUTKAN PEMBELIAN =====
async function lanjutBeli() {
    if (!paketDipilih) return;

    const input = document.getElementById("inputNomor");
    const errorEl = document.getElementById("modalError");
    const btn = document.getElementById("btnLanjut");
    const nomorHP = input.value.trim();

    errorEl.innerText = "";

    if (nomorHP === "" || !/^[0-9]+$/.test(nomorHP)) {
        errorEl.innerText = "Nomor HP tidak valid! Harus angka saja tanpa huruf atau simbol.";
        input.focus();
        return;
    }

    if (nomorHP.length < 10 || nomorHP.length > 13) {
        errorEl.innerText = "Panjang nomor harus 10 sampai 13 digit angka.";
        input.focus();
        return;
    }

    const namaTersimpan = paketDipilih.nama;
    const hargaTersimpan = paketDipilih.harga;
    const idTersimpan = paketDipilih.productId;

    btn.disabled = true;
    btn.innerText = "Memproses...";

    try {
        const res = await fetch(WORKER_URL + "/order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ productId: idTersimpan, tujuan: nomorHP }),
        });

        const json = await res.json();

        if (!json.success) {
            errorEl.innerText = json.message || "Pembelian gagal diproses.";
            btn.disabled = false;
            btn.innerText = "Coba Lagi";
            return;
        }

        const d = json.data;

        tutupModal();

        tampilkanPesan(
            "✅ Pesanan berhasil diproses!\n" +
            "Paket: " + namaTersimpan + "\n" +
            "Nomor HP: " + nomorHP + "\n" +
            "Harga: Rp " + hargaTersimpan.toLocaleString("id-ID") + "\n" +
            "Status: " + (d.status || "success") + "\n" +
            "Ref ID: " + (d.reffId || "-") + "\n" +
            (d.sn ? "SN: " + d.sn : "") +
            "\n\nTerima kasih telah berbelanja di PELITA PURNAMA."
        );
    } catch (err) {
        errorEl.innerText = "Koneksi gagal: " + err.message;
        btn.disabled = false;
        btn.innerText = "Coba Lagi";
    }
}

// ===== RESET PENCARIAN =====
function resetPencarian() {
    document.getElementById("cariGB").value = "";
    renderKatalog();
}

// ===== EVENT =====
document.addEventListener("DOMContentLoaded", () => {
    muatProduk();

    const cariGB = document.getElementById("cariGB");
    if (cariGB) cariGB.addEventListener("input", renderKatalog);

    const modal = document.getElementById("modalBeli");
    if (modal) {
        modal.addEventListener("click", (e) => {
            if (e.target === modal) tutupModal();
        });
    }

    const inputNomor = document.getElementById("inputNomor");
    if (inputNomor) {
        inputNomor.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                lanjutBeli();
            }
        });
    }
});

// ===== TAMPILKAN PESAN =====
function tampilkanPesan(teks) {
    let elemenPesan = document.getElementById("pesan");
    elemenPesan.innerText = teks;
    elemenPesan.style.display = "block";
    elemenPesan.scrollIntoView({ behavior: "smooth", block: "center" });
}