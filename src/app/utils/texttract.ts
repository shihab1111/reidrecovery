import { TextractClient, DetectDocumentTextCommand } from "@aws-sdk/client-textract";

export async function getTicketData(imageBuffer: any) {
    const client = new TextractClient({ region: "us-east-1" });

    if (!imageBuffer || !Buffer.isBuffer(imageBuffer)) {
        throw new Error("Invalid image buffer provided");
    }

    const params = { Document: { Bytes: imageBuffer } };

    try {
        const command = new DetectDocumentTextCommand(params);
        const response = await client.send(command);

        let ticketInfo: any = {
            ticketNo: null,
            date: null,
            yardage: null,
            truckNo: null
        };

        if (!response.Blocks) throw new Error("No text blocks found");

        const lines = response.Blocks
            .filter((b: any) => b.BlockType === "LINE")
            .map((b: any) => b.Text.toUpperCase());

        // Debug: console.log(lines); // Uncomment to see exactly what AWS sees

        for (let i = 0; i < lines.length; i++) {
            const text = lines[i];

            // 1. TICKET NUMBER
            if (text.includes("TICKET NUMBER")) {
                // Try to get it from the same line, otherwise look at the next line
                const match = text.match(/(\d{7,})/); 
                ticketInfo.ticketNo = match ? match[1] : (lines[i+1]?.match(/(\d{7,})/)?.[1]);
            }

            // 2. DATE
            const dateMatch = text.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
            if (dateMatch && !ticketInfo.date) {
                ticketInfo.date = dateMatch[1];
            }

            // 3. PAY VOLUME (YARDAGE) - Looking for 55.2
            if (text.includes("PAY VOLUME") || text.includes("VOLUME(CY)")) {
                // Check current line first, then next line
                const yardMatch = text.match(/(\d+\.\d+)/) || lines[i+1]?.match(/(\d+\.\d+)/);
                if (yardMatch) ticketInfo.yardage = yardMatch[1];
            }

            // 4. TRUCK NO (The 00025938 under DebrisTech)
            // On this ticket, '00025938' often appears on the line AFTER 'DebrisTech'
            // or as a standalone number near 'SubCode'
            if (text.includes("DEBRISTECH") || text.includes("TRUCK NUMBER")) {
                // Look at this line and the next 2 lines for an 8-digit number starting with 000
                const potentialTruck = lines[i] + " " + (lines[i+1] || "") + " " + (lines[i+2] || "");
                const truckMatch = potentialTruck.match(/(000\d{5})/);
                if (truckMatch) ticketInfo.truckNo = truckMatch[1];
            }
        }

        // Fallback for TruckNo if not found: Look for the specific '00025938' pattern anywhere
        if (!ticketInfo.truckNo) {
            const fallback = lines.find(l => l.match(/^000\d{5}$/));
            if (fallback) ticketInfo.truckNo = fallback.trim();
        }

        return ticketInfo;

    } catch (error: any) {
        console.error("Textract Error:", error);
        throw new Error(`Failed: ${error.message}`);
    }
}