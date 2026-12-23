const { relativePath } = require("../Logics/RelativePath");
const goldService = require("../Service/GoldService");
const axios = require("axios");
const { addGoldValidation, getGoldValidation, updateGoldValidation, deleteGoldValidation,isIdPresentOrNot } = require("../Validation/GoldValidation");
const logger = require("../utils/Logger");

const tenantValidation=require('./TenantController')
const userValidation=require('./UserController');
const { goldTodayPrice } = require("../Logics/GoldTodayPrice");
const {AppError} = require("../Logics/AppError");

const addGold = async (req,res,next) => {
  let details = req.body;
  //console.log('gold',details)

// const appraised_value=details.weight * gold_rate*(details.purity/100)

let gold_image = req.uploadedFiles?.gold_image || null;

//For purity input is Kartat value implement this
// details.purity=((Number(details.purity)/24)*100).toFixed(2)

  try {
    await addGoldValidation(details,gold_image)
    const result = await goldService.addGold(details,gold_image);
    logger.info("Gold Added Successfully")
    res.status(200).send({
      success: true,
      data: Number(result.insertId),
    });
  } catch (err) {
    next(err) 
  }
};

const getAllGold = async (req,res,next) => {
  try {
    const results = await goldService.getAllGold();
    logger.info("getAllGold Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllGoldByUserId = async (req,res,next) => {
  const {user_id}=req.params
  try {
    await userValidation.getUser(user_id)
    const results = await goldService.getAllGoldByUserId(user_id);
    logger.info("getAllGoldByUserId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getAllGoldByTenantId = async (req,res,next) => {
  const{tenant_id}=req.params
  try {
    await tenantValidation.getTenant(tenant_id)
    const results = await goldService.getAllGoldByTenantId(tenant_id);
    logger.info("getAllGoldByTenantId Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const getGold = async (req,res,next) => {
  const {gold_id}=req.params
  
  try {
    await getGoldValidation(gold_id)
    const results = await goldService.getGold(gold_id);
    logger.info("Gold Fetched Successfully")
    res.status(200).send({success:true,data:results});
  } catch (err) {
    next(err)
  }
};

const updateGold = async (req, res, next) => {
  const { gold_id } = req.params;
  const details = req.body;
  

  try {
    // Get uploaded image paths (already processed by middleware)
    const newImages = req.uploadedFiles?.gold_image || []; // ✅ Array of relative paths

    // Validate
    await updateGoldValidation(gold_id, details, newImages[0] || null);

    // Update in DB
    await goldService.updateGold(gold_id, details, newImages);

    logger.info("Updated Gold Successfully");
    res.status(200).json({ success: true, data: "Gold Updated Successfully" });
  } catch (err) {
    next(err);
  }
};

const deleteGold = async (req,res,next) => {
  const { gold_id } = req.params;
  try {
    await deleteGoldValidation(gold_id)
    await goldService.deleteGold(gold_id);
    logger.info("Deleted Gold Successfully")
    res.status(200).send({success:true, data: "Gold Deleted Successfully" });
  } catch (err) {
    next(err)
  }
};

module.exports = {
  addGold,
  getAllGold,
  getGold,
  updateGold,
  deleteGold,
  getAllGoldByTenantId,
  getAllGoldByUserId
};
